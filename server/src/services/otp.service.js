import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { env, isSuperAdminBootstrapEmail } from "../config/env.js";
import { User } from "../models/user.model.js";
import { PendingAuth } from "../models/pending-auth.model.js";
import { getAppSettings } from "../models/app-setting.model.js";
import { ROLES, USER_STATUSES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { revokeAllUserSessions } from "./auth.service.js";

const ensureOtpKey = () => {
  if (!env.EMAIL_SENDER_OTP_KEY) {
    throw ApiError.badRequest(
      "EMAIL_SENDER_OTP_KEY is not configured in server/.env."
    );
  }
  return env.EMAIL_SENDER_OTP_KEY.trim();
};

const getCleanDomain = () =>
  String(env.APP_DOMAIN || "localhost")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");

const signHmacHex = (key, message) =>
  crypto.createHmac("sha256", key).update(message).digest("hex");

const timingSafeHexEqual = (a = "", b = "") => {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

export const buildZeroProxyStartUrl = ({ email, purpose, redirectUrl }) => {
  const key = ensureOtpKey();
  const normalizedEmail = String(email).trim().toLowerCase();
  const exp = Math.floor(Date.now() / 1000) + 300;

  const message = `start:${normalizedEmail}:${purpose}:${redirectUrl}:${exp}`;
  const sig = signHmacHex(key, message);

  const base = env.EMAIL_SENDER_OTP_BASE.replace(/\/+$/, "");
  const params = new URLSearchParams({
    domain: getCleanDomain(),
    email: normalizedEmail,
    purpose,
    redirectUrl,
    exp: String(exp),
    sig,
  });

  return {
    verifyUrl: `${base}/session/start?${params.toString()}`,
    exp,
  };
};

export const verifyZeroProxyCallback = ({ token, email, purpose, exp, sig }) => {
  const key = ensureOtpKey();

  if (!token || !email || !purpose || !exp || !sig) {
    throw ApiError.badRequest("Missing required OTP callback parameters");
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Number(exp) < nowSec) {
    throw ApiError.badRequest("Verification link has expired. Please try again.");
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const message = `verified:${token}:${normalizedEmail}:${purpose}:${exp}`;
  const expectedSig = signHmacHex(key, message);

  if (!timingSafeHexEqual(expectedSig, String(sig))) {
    throw ApiError.unauthorized("Invalid OTP verification signature");
  }

  return { token, email: normalizedEmail, purpose, exp: Number(exp) };
};

export const startHostedRegister = async (payload, callbackBaseUrl) => {
  const settings = await getAppSettings();
  if (!settings.registrationOpen) {
    throw ApiError.forbidden("New account registrations are currently closed.");
  }

  const email = payload.email.trim().toLowerCase();
  const username = payload.username.trim().toLowerCase();

  const existing = await User.findOne({
    $or: [{ email }, { username }],
  })
    .select("email username")
    .lean();

  if (existing) {
    if (existing.email === email) {
      throw ApiError.conflict("An account with this email already exists");
    }
    throw ApiError.conflict("This username is already taken");
  }

  const passwordHash = await bcrypt.hash(payload.password, 12);

  await PendingAuth.findOneAndUpdate(
    { email, purpose: "register" },
    {
      $set: {
        email,
        purpose: "register",
        fullName: payload.fullName.trim(),
        username,
        phone: payload.phone || null,
        avatarUrl: payload.avatarUrl || null,
        passwordHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  const redirectUrl = `${callbackBaseUrl.replace(/\/+$/, "")}/api/v1/auth/otp/callback`;
  const { verifyUrl, exp } = buildZeroProxyStartUrl({
    email,
    purpose: "register",
    redirectUrl,
  });

  return { verifyUrl, exp };
};

/**
 * A8: Anti-enumeration & anti-griefing forgot-password starter.
 * - Never returns 404 when email does not exist (returns generic ok response).
 * - Does not overwrite an unexpired pending reset request.
 */
export const startHostedForgotPassword = async ({ email, newPassword }, callbackBaseUrl) => {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select("_id").lean();

  if (!user) {
    return {
      accepted: true,
      verifyUrl: null,
      exp: null,
      message: "If an account exists for this email, you can continue verification.",
    };
  }

  const now = new Date();
  const existingPending = await PendingAuth.findOne({
    email: normalizedEmail,
    purpose: "forgot_password",
    expiresAt: { $gt: now },
  }).lean();

  if (!existingPending) {
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await PendingAuth.findOneAndUpdate(
      { email: normalizedEmail, purpose: "forgot_password" },
      {
        $set: {
          email: normalizedEmail,
          purpose: "forgot_password",
          passwordHash,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        },
      },
      { upsert: true, returnDocument: "after" }
    );
  }

  const redirectUrl = `${callbackBaseUrl.replace(/\/+$/, "")}/api/v1/auth/otp/callback`;
  const { verifyUrl, exp } = buildZeroProxyStartUrl({
    email: normalizedEmail,
    purpose: "forgot_password",
    redirectUrl,
  });

  return {
    accepted: true,
    verifyUrl,
    exp,
    message: "If an account exists for this email, you can continue verification.",
  };
};

export const completeHostedCallback = async (query) => {
  const verified = verifyZeroProxyCallback(query);
  const { email, purpose } = verified;

  const pending = await PendingAuth.findOne({ email, purpose });
  if (!pending) {
    throw ApiError.badRequest(
      "Pending verification session expired or already completed. Please try again."
    );
  }

  if (purpose === "register") {
    const existing = await User.findOne({
      $or: [{ email }, { username: pending.username }],
    })
      .select("_id")
      .lean();

    if (!existing) {
      await User.create({
        fullName: pending.fullName,
        username: pending.username,
        email,
        phone: pending.phone || null,
        avatarUrl: pending.avatarUrl || null,
        passwordHash: pending.passwordHash,
        isEmailVerified: true,
        role: isSuperAdminBootstrapEmail(email) ? ROLES.SUPER_ADMIN : ROLES.STUDENT,
        status: USER_STATUSES.ACTIVE,
      });
    }
    await PendingAuth.deleteOne({ _id: pending._id });
    return { purpose: "register", email };
  }

  if (purpose === "forgot_password") {
    const updated = await User.findOneAndUpdate(
      { email },
      { $set: { passwordHash: pending.passwordHash, isEmailVerified: true } },
      { returnDocument: "after" }
    );
    if (!updated) {
      throw ApiError.notFound("Account no longer exists");
    }
    // A7: Revoke all active sessions and bump tokenVersion on password reset
    await revokeAllUserSessions(updated._id);
    await PendingAuth.deleteOne({ _id: pending._id });
    return { purpose: "forgot_password", email };
  }

  throw ApiError.badRequest("Unsupported OTP purpose");
};
