import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { env } from "../config/env.js";

const buildLimiter = ({ windowMs, max, message, keyGenerator, skipInTest = true }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => skipInTest && env.isTest && req.headers["x-test-rate-limit"] !== "1",
    ...(keyGenerator ? { keyGenerator } : {}),
    message: {
      success: false,
      message,
      code: "RATE_LIMIT_EXCEEDED",
    },
  });

const userOrIpKey = (req) =>
  req.user?.id ? `u:${req.user.id}` : ipKeyGenerator(req.ip || "127.0.0.1");

export const authRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many authentication attempts. Please try again later.",
});

export const forgotPasswordRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    return email ? `fp:${email}` : `fp-ip:${ipKeyGenerator(req.ip || "127.0.0.1")}`;
  },
  message: "Too many password reset requests. Please try again later.",
});

export const refreshRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 120,
  message: "Too many session refresh requests. Please try again shortly.",
});

export const apiRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 180,
  message: "Too many requests. Please slow down.",
});

export const ocrRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 5,
  keyGenerator: userOrIpKey,
  message: "OCR rate limit reached (max 5 requests/minute). Please wait a moment.",
});

export const uploadRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: userOrIpKey,
  message: "Upload rate limit reached. Please try again shortly.",
});

export const testGenerateRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: userOrIpKey,
  message: "Too many test generation requests. Please wait a moment.",
});

export const attemptSaveRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 120,
  keyGenerator: userOrIpKey,
  message: "Too many rapid save requests. Please slow down.",
});

export const avatarUploadRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => `avatar-ip:${ipKeyGenerator(req.ip || "127.0.0.1")}`,
  message: "Too many avatar upload requests. Please try again later.",
});
