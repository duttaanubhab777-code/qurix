import jwt from "jsonwebtoken";
import {
  env,
  ACCESS_TOKEN_TTL_MS,
  REFRESH_TOKEN_TTL_MS,
} from "../config/env.js";
import { User } from "../models/user.model.js";
import { USER_STATUSES, normalizeRole } from "../constants/roles.constants.js";
import { getPermissionsForRole } from "../constants/permissions.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { getAuthCookieOptions } from "../utils/generateToken.js";
import * as authService from "../services/auth.service.js";

const extractAccessToken = (req) => {
  if (req.cookies?.accessToken) {
    return req.cookies.accessToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return null;
};

const resolveAuthenticatedUser = async (token) => {
  let decoded;
  try {
    decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  } catch {
    throw ApiError.unauthorized("Access token expired or invalid");
  }

  const user = await User.findById(decoded.sub).lean();

  if (!user) {
    throw ApiError.unauthorized("User account no longer exists");
  }
  if (user.status !== USER_STATUSES.ACTIVE) {
    throw ApiError.forbidden("Your account is suspended or inactive");
  }

  // Reject tokens issued before a password change, role change, suspend, or force-logout
  const currentVersion = user.tokenVersion || 0;
  const tokenVersion = decoded.tv ?? 0;
  if (tokenVersion !== currentVersion) {
    throw ApiError.unauthorized("Session has been revoked. Please sign in again.");
  }

  const canonicalRole = normalizeRole(user.role);

  return {
    ...user,
    id: user._id.toString(),
    role: canonicalRole,
    permissions: getPermissionsForRole(canonicalRole),
    assignedSubjectIds: (user.assignedSubjectIds || []).map((id) => id.toString()),
  };
};

const trySilentCookieRefresh = async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) return null;

  try {
    const refreshed = await authService.refreshSession([refreshToken], {
      ip: req.ip || req.socket?.remoteAddress || "",
      userAgent: req.headers["user-agent"] || "",
    });
    if (res && typeof res.cookie === "function") {
      res.cookie(
        "accessToken",
        refreshed.accessToken,
        getAuthCookieOptions(ACCESS_TOKEN_TTL_MS, req)
      );
      res.cookie(
        "refreshToken",
        refreshed.refreshToken,
        getAuthCookieOptions(REFRESH_TOKEN_TTL_MS, req)
      );
    }
    return await resolveAuthenticatedUser(refreshed.accessToken);
  } catch {
    return null;
  }
};

export const requireAuth = async (req, res, next) => {
  const token = extractAccessToken(req);

  if (token) {
    try {
      req.user = await resolveAuthenticatedUser(token);
      return next();
    } catch (err) {
      if (err?.statusCode === 403) throw err;
    }
  }

  const refreshedUser = await trySilentCookieRefresh(req, res);
  if (refreshedUser) {
    req.user = refreshedUser;
    return next();
  }

  throw ApiError.unauthorized("Authentication required");
};

export const optionalAuth = async (req, res, next) => {
  const token = extractAccessToken(req);
  if (token) {
    try {
      req.user = await resolveAuthenticatedUser(token);
      return next();
    } catch {
      // fall through to silent refresh
    }
  }

  req.user = (await trySilentCookieRefresh(req, res)) || null;
  next();
};
