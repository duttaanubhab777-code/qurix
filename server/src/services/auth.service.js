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
    expiresAt: getRefreshExpiryDate(7),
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

  // .env-এর ADMIN_EMAILS-এ থাকলে অটোমেটিক ADMIN রোল পাবে
  const assignedRole = isAdminEmail(data.email) ? ROLES.ADMIN : ROLES.STUDENT;

  /*
   * TODO (OTP Phase — Frontend রেডি হলে এখানে Zero-Proxy Hosted OTP চালু হবে):
   * 1. PendingAuth-এ ডেটা সেভ করে HMAC-SHA256 সাইনড verifyUrl রিটার্ন করব
   * 2. GET /api/v1/auth/otp-callback-এ সিগনেচার যাচাই করে User.create() করব
   */
  const user = await User.create({
    fullName: data.fullName,
    username: data.username,
    email: data.email,
    phone: data.phone ?? null,
    passwordHash: data.password, // pre-save hook bcrypt হ্যাশ করবে
    role: assignedRole,
    isEmailVerified: false, // OTP অন হলে callback থেকে true হবে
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

  // .env-এর সাথে DB-র ADMIN রোল সিঙ্ক রাখবে (সিস্টেম ইমেইল ছাড়া কেউ admin হবে না)
  const expectedRole = isAdminEmail(user.email)
    ? ROLES.ADMIN
    : user.role === ROLES.ADMIN
      ? ROLES.STUDENT
      : user.role;

  if (user.role !== expectedRole) {
    user.role = expectedRole;
    await user.save();
  }

  // শেষ ২০টি লগইন IP ও IST সময় সেভ হবে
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

export const refreshSession = async (rawRefreshToken, meta) => {
  if (!rawRefreshToken) {
    throw ApiError.unauthorized("Refresh token is missing");
  }

  const decoded = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET);
  const tokenHash = hashToken(rawRefreshToken);

  const session = await AuthSession.findOne({
    refreshTokenHash: tokenHash,
    userId: decoded.sub,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });

  if (!session) {
    throw ApiError.unauthorized("Session expired or revoked");
  }

  const user = await User.findById(decoded.sub);
  if (!user || user.status !== USER_STATUSES.ACTIVE) {
    throw ApiError.unauthorized("User account unavailable");
  }

  // Refresh Token Rotation: পুরোনো সেশন রিভোক করে নতুন টোকেন দেবে
  session.isRevoked = true;
  await session.save();

  const tokens = await createSessionAndTokens(user, {
    ...meta,
    platform: session.platform,
  });

  return { user: formatUserResponse(user), ...tokens };
};

export const logoutSession = async (rawRefreshToken) => {
  if (!rawRefreshToken) return;
  await AuthSession.updateOne(
    { refreshTokenHash: hashToken(rawRefreshToken) },
    { $set: { isRevoked: true } }
  );
};
