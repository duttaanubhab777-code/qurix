import jwt from "jsonwebtoken";
import { env, isAdminEmail } from "../config/env.js";
import { User } from "../models/user.model.js";
import { ROLES, USER_STATUSES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { getAuthCookieOptions } from "../utils/generateToken.js";
import * as authService from "../services/auth.service.js";

const ACCESS_COOKIE_MS = 2 * 60 * 60 * 1000;
const REFRESH_COOKIE_MS = 30 * 24 * 60 * 60 * 1000;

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

  // .env-এর ADMIN_EMAILS এবং DB—দুটোতেই থাকলে তবেই ADMIN রোল পাবে
  const effectiveRole = isAdminEmail(user.email)
    ? ROLES.ADMIN
    : user.role === ROLES.ADMIN
      ? ROLES.STUDENT
      : user.role;

  return {
    ...user,
    id: user._id.toString(),
    role: effectiveRole,
  };
};

/**
 * Seamless server-side HttpOnly cookie refresh:
 * If accessToken is missing/expired but a valid 30-day refreshToken HttpOnly cookie
 * is present, mint a fresh accessToken cookie in-place and authenticate the request
 * without returning a 401 or forcing a client-side refresh round-trip.
 */
const trySilentCookieRefresh = async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) return null;

  try {
    const refreshed = await authService.refreshSession([refreshToken], {
      ip: req.ip || req.socket?.remoteAddress || "",
      userAgent: req.headers["user-agent"] || "",
    });
    if (res && typeof res.cookie === "function") {
      res.cookie("accessToken", refreshed.accessToken, getAuthCookieOptions(ACCESS_COOKIE_MS, req));
      res.cookie("refreshToken", refreshed.refreshToken, getAuthCookieOptions(REFRESH_COOKIE_MS, req));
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
      // Only attempt silent refresh on 401 (expired/invalid access token), not 403 (suspended)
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

/**
 * পাবলিক রাউটে টোকেন থাকলে req.user সেট করে, না থাকলে বা এক্সপায়ার হলে req.user = null রেখে এগিয়ে যায়।
 */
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
