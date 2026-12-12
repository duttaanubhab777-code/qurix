import jwt from "jsonwebtoken";
import { env, isAdminEmail } from "../config/env.js";
import { User } from "../models/user.model.js";
import { AuthSession } from "../models/auth.model.js";
import { ROLES, USER_STATUSES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { hashToken, getRefreshExpiryDate } from "../utils/generateToken.js";

const formatUserResponse = (userDoc) => {
  const user = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete user.passwordHash;
  delete user.loginHistory;

  const effectiveRole = isAdminEmail(user.email)
    ? ROLES.ADMIN
    : user.role === ROLES.ADMIN
      ? ROLES.STUDENT
      : user.role;

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    role: effectiveRole,
    isEmailVerified: user.isEmailVerified,
    avatarUrl: user.avatarUrl,
    classLevels: user.classLevels,
    gamification: user.gamification,
  };
};

const createSessionAndTokens = async (user, { platform = "WEB", ip = "", userAgent = "" }) => {
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  await AuthSession.create({
    userId: user._id,
    refreshTokenHash: hashToken(refreshToken),
    platform,
    ipAddress: ip,
    userAgent,
    expiresAt: getRefreshExpiryDate(30),
  });

  return { accessToken, refreshToken };
};

export const registerUser = async (data, meta) => {
  const existing = await User.findOne({
    $or: [{ email: data.email }, { username: data.username }],
  }).lean();

  if (existing) {
    if (existing.email === data.email) {
      throw ApiError.conflict("Email is already registered");
    }
    throw ApiError.conflict("Username is already taken");
  }

  const assignedRole = isAdminEmail(data.email) ? ROLES.ADMIN : ROLES.STUDENT;

  const user = await User.create({
    fullName: data.fullName,
    username: data.username,
    email: data.email,
    phone: data.phone ?? null,
    passwordHash: data.password,
    role: assignedRole,
    isEmailVerified: false,
    classLevels: data.classLevels || [],
  });

  const tokens = await createSessionAndTokens(user, meta);
  return { user: formatUserResponse(user), ...tokens };
};

export const loginUser = async ({ identifier, password, platform = "WEB" }, meta) => {
  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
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

  const expectedRole = isAdminEmail(user.email)
    ? ROLES.ADMIN
    : user.role === ROLES.ADMIN
      ? ROLES.STUDENT
      : user.role;

  if (user.role !== expectedRole) {
    user.role = expectedRole;
    await user.save();
  }

  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        loginHistory: {
          $each: [
            {
              ip: meta.ip || "unknown",
              userAgent: meta.userAgent || "",
              loggedInAt: new Date(),
            },
          ],
          $slice: -20,
        },
      },
    }
  );

  const tokens = await createSessionAndTokens(user, { ...meta, platform });
  return { user: formatUserResponse(user), ...tokens };
};

/**
 * Refresh session safely without multi-tab / mobile retry rotation races.
 * Accepts a single token or an ordered array of candidate tokens (body first, cookie fallback).
 */
export const refreshSession = async (rawTokenInput, meta) => {
  const candidates = [
    ...new Set(
      (Array.isArray(rawTokenInput) ? rawTokenInput : [rawTokenInput])
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean)
    ),
  ];

  if (candidates.length === 0) {
    throw ApiError.unauthorized("Refresh token is missing");
  }

  let matchedSession = null;
  let matchedToken = null;
  let matchedDecoded = null;

  for (const candidate of candidates) {
    let decoded;
    try {
      decoded = jwt.verify(candidate, env.JWT_REFRESH_SECRET);
    } catch {
      continue;
    }

    const session = await AuthSession.findOne({
      refreshTokenHash: hashToken(candidate),
      userId: decoded.sub,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    });

    if (session) {
      matchedSession = session;
      matchedToken = candidate;
      matchedDecoded = decoded;
      break;
    }
  }

  if (!matchedSession || !matchedDecoded) {
    throw ApiError.unauthorized("Session expired or revoked");
  }

  const user = await User.findById(matchedDecoded.sub);
  if (!user || user.status !== USER_STATUSES.ACTIVE) {
    throw ApiError.unauthorized("User account unavailable");
  }

  // Keep session valid across concurrent mobile/multi-tab requests; slide expiry forward
  const jwtExpMs = (matchedDecoded.exp || 0) * 1000;
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  const nearJwtExpiry = jwtExpMs - Date.now() < threeDaysMs;

  if (nearJwtExpiry) {
    // Mint a fresh refresh session without immediately killing the old one in-flight
    const tokens = await createSessionAndTokens(user, {
      ...meta,
      platform: matchedSession.platform,
    });
    return { user: formatUserResponse(user), ...tokens };
  }

  matchedSession.expiresAt = getRefreshExpiryDate(30);
  if (meta?.ip) matchedSession.ipAddress = meta.ip;
  if (meta?.userAgent) matchedSession.userAgent = meta.userAgent;
  await matchedSession.save();

  const accessToken = user.generateAccessToken();
  return {
    user: formatUserResponse(user),
    accessToken,
    refreshToken: matchedToken,
  };
};

export const logoutSession = async (rawTokenInput) => {
  const candidates = [
    ...new Set(
      (Array.isArray(rawTokenInput) ? rawTokenInput : [rawTokenInput])
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter(Boolean)
    ),
  ];
  if (candidates.length === 0) return;

  await AuthSession.updateMany(
    { refreshTokenHash: { $in: candidates.map(hashToken) } },
    { $set: { isRevoked: true } }
  );
};
