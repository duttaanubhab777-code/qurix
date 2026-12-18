import jwt from "jsonwebtoken";
import {
  env,
  isSuperAdminBootstrapEmail,
  REFRESH_TOKEN_TTL_MS,
} from "../config/env.js";
import { User } from "../models/user.model.js";
import { AuthSession } from "../models/auth.model.js";
import { ROLES, USER_STATUSES, normalizeRole } from "../constants/roles.constants.js";
import { getPermissionsForRole } from "../constants/permissions.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { hashToken, getRefreshExpiryDate } from "../utils/generateToken.js";

const ROTATION_GRACE_MS = 45 * 1000; // 45s grace window for parallel tabs

export const formatUserResponse = (userDoc) => {
  const user = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete user.passwordHash;
  delete user.loginHistory;

  const canonicalRole = normalizeRole(user.role);

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    role: canonicalRole,
    permissions: getPermissionsForRole(canonicalRole),
    isEmailVerified: user.isEmailVerified,
    avatarUrl: user.avatarUrl,
    classLevels: user.classLevels || [],
    targetExamIds: (user.targetExamIds || []).map((id) =>
      id && id._id ? id._id.toString() : id.toString()
    ),
    assignedSubjectIds: (user.assignedSubjectIds || []).map((id) => id.toString()),
    preferences: user.preferences || { theme: "system", language: "EN", motion: "auto" },
    onboarding: {
      completedAt: user.onboarding?.completedAt || null,
      version: user.onboarding?.version ?? 1,
    },
    leaderboardOptOut: Boolean(user.leaderboardOptOut),
    gamification: user.gamification,
  };
};

const enforceSessionCap = async (userId) => {
  const maxSessions = env.MAX_SESSIONS_PER_USER || 10;
  const activeSessions = await AuthSession.find({
    userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .select("_id")
    .lean();

  if (activeSessions.length > maxSessions) {
    const excessIds = activeSessions.slice(maxSessions).map((s) => s._id);
    await AuthSession.updateMany(
      { _id: { $in: excessIds } },
      { $set: { isRevoked: true } }
    );
  }
};

const createSessionAndTokens = async (
  user,
  { platform = "WEB", ip = "", userAgent = "" } = {}
) => {
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  const session = await AuthSession.create({
    userId: user._id,
    refreshTokenHash: hashToken(refreshToken),
    platform,
    ipAddress: ip,
    userAgent,
    lastUsedAt: new Date(),
    expiresAt: getRefreshExpiryDate(REFRESH_TOKEN_TTL_MS),
  });

  await enforceSessionCap(user._id);

  return { accessToken, refreshToken, session };
};

/**
 * Revokes all active sessions for a user and increments tokenVersion so
 * existing access and refresh JWTs become invalid immediately.
 */
export const revokeAllUserSessions = async (userId) => {
  await Promise.all([
    User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }),
    AuthSession.updateMany(
      { userId, isRevoked: false },
      { $set: { isRevoked: true, graceUntil: null } }
    ),
  ]);
};

export const listUserSessions = async (userId) => {
  const sessions = await AuthSession.find({
    userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .select("platform ipAddress userAgent lastUsedAt createdAt expiresAt")
    .sort({ lastUsedAt: -1, createdAt: -1 })
    .lean();

  return sessions.map((s) => ({
    id: s._id.toString(),
    platform: s.platform,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    lastUsedAt: s.lastUsedAt || s.createdAt,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
  }));
};

export const loginUser = async ({ identifier, password, platform = "WEB" }, meta = {}) => {
  const normalizedIdentifier = String(identifier || "").trim().toLowerCase();
  const user = await User.findOne({
    $or: [{ email: normalizedIdentifier }, { username: normalizedIdentifier }],
  }).select("+passwordHash");

  if (!user) {
    throw ApiError.unauthorized("Invalid credentials");
  }
  if (user.status !== USER_STATUSES.ACTIVE) {
    throw ApiError.forbidden("Your account is suspended or inactive");
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw ApiError.unauthorized("Invalid credentials");
  }

  // Bootstrap verified SUPER_ADMIN_EMAILS once; NEVER downgrade any existing DB role
  let roleChanged = false;
  if (
    user.isEmailVerified &&
    isSuperAdminBootstrapEmail(user.email) &&
    normalizeRole(user.role) !== ROLES.SUPER_ADMIN
  ) {
    user.role = ROLES.SUPER_ADMIN;
    user.roleChangedAt = new Date();
    roleChanged = true;
  } else if (user.role === ROLES.REVIEWER) {
    user.role = ROLES.TEACHER;
    roleChanged = true;
  }

  const now = new Date();
  user.lastLoginAt = now;

  if (roleChanged) {
    await user.save();
  }

  await User.updateOne(
    { _id: user._id },
    {
      $set: { lastLoginAt: now },
      $push: {
        loginHistory: {
          $each: [
            {
              ip: meta.ip || "unknown",
              userAgent: meta.userAgent || "",
              loggedInAt: now,
            },
          ],
          $slice: -20,
        },
      },
    }
  );

  const tokens = await createSessionAndTokens(user, { ...meta, platform });
  return {
    user: formatUserResponse(user),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
};

export const refreshSession = async (refreshTokenInput, meta = {}) => {
  const candidates = (Array.isArray(refreshTokenInput) ? refreshTokenInput : [refreshTokenInput])
    .filter((t) => typeof t === "string" && t.trim().length > 0);

  if (candidates.length === 0) {
    throw ApiError.unauthorized("Refresh token is missing");
  }

  let session = null;
  let matchedToken = null;
  let decoded = null;
  const now = new Date();

  for (const token of candidates) {
    try {
      const payload = jwt.verify(token, env.JWT_REFRESH_SECRET);
      const tokenHash = hashToken(token);
      const found = await AuthSession.findOne({
        userId: payload.sub,
        refreshTokenHash: tokenHash,
        expiresAt: { $gt: now },
      });

      if (!found) continue;

      // Allow active sessions OR recently rotated sessions still inside the short grace window
      const withinGrace =
        found.isRevoked &&
        found.graceUntil &&
        new Date(found.graceUntil).getTime() > now.getTime();

      if (!found.isRevoked || withinGrace) {
        session = found;
        matchedToken = token;
        decoded = payload;
        break;
      }
    } catch {
      // try next candidate
    }
  }

  if (!session || !decoded || !matchedToken) {
    throw ApiError.unauthorized("Refresh session is invalid or expired");
  }

  const user = await User.findById(decoded.sub);
  if (!user || user.status !== USER_STATUSES.ACTIVE) {
    throw ApiError.unauthorized("User account is no longer active");
  }

  if ((decoded.tv ?? 0) !== (user.tokenVersion || 0)) {
    throw ApiError.unauthorized("Session has been revoked. Please sign in again.");
  }

  // Rotate refresh token and revoke previous session (with 45s grace window for parallel tabs)
  const newAccessToken = user.generateAccessToken();
  const newRefreshToken = user.generateRefreshToken();

  const replacement = await AuthSession.create({
    userId: user._id,
    refreshTokenHash: hashToken(newRefreshToken),
    platform: session.platform || "WEB",
    ipAddress: meta.ip || session.ipAddress || "",
    userAgent: meta.userAgent || session.userAgent || "",
    lastUsedAt: now,
    expiresAt: getRefreshExpiryDate(REFRESH_TOKEN_TTL_MS),
  });

  if (!session.isRevoked) {
    await AuthSession.updateOne(
      { _id: session._id },
      {
        $set: {
          isRevoked: true,
          replacedBySessionId: replacement._id,
          graceUntil: new Date(now.getTime() + ROTATION_GRACE_MS),
          lastUsedAt: now,
        },
      }
    );
  }

  await enforceSessionCap(user._id);

  return {
    user: formatUserResponse(user),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

export const logoutSession = async (refreshTokenInput) => {
  const candidates = (Array.isArray(refreshTokenInput) ? refreshTokenInput : [refreshTokenInput])
    .filter((t) => typeof t === "string" && t.trim().length > 0);

  if (candidates.length === 0) return;

  const hashes = candidates.map(hashToken);
  await AuthSession.updateMany(
    { refreshTokenHash: { $in: hashes } },
    { $set: { isRevoked: true, graceUntil: null } }
  );
};
