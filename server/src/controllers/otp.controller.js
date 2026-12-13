import { z } from "zod";
import { env } from "../config/env.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import * as otpService from "../services/otp.service.js";

export const startRegisterOtpSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(80),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3)
      .max(30)
      .regex(
        /^[a-z0-9_-]+$/,
        "Only lowercase letters, numbers, underscores, and dashes allowed"
      ),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().nullable().optional().default(null),
    avatarUrl: z
      .string()
      .trim()
      .url("Invalid avatar URL")
      .max(1000)
      .nullable()
      .optional()
      .default(null),
    password: z.string().min(8).max(128),
  }),
});

export const startForgotPasswordOtpSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email(),
    newPassword: z.string().min(8).max(128),
  }),
});

const resolveBaseUrl = (req) => {
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"] || req.get("host");
  return `${proto}://${host}`;
};

const resolveFrontendOrigin = (req) => {
  const firstClient = env.CLIENT_URL.split(",")[0]?.trim();
  if (env.NODE_ENV === "production") {
    return resolveBaseUrl(req);
  }
  return firstClient || resolveBaseUrl(req);
};

const mapOtpErrorCode = (err) => {
  const msg = String(err?.message || "").toLowerCase();
  if (msg.includes("expired")) return "expired";
  if (msg.includes("signature") || msg.includes("tampered")) return "invalid_signature";
  if (msg.includes("already")) return "already_registered";
  if (msg.includes("closed") || msg.includes("disabled")) return "registration_closed";
  if (msg.includes("not found") || msg.includes("no pending")) return "not_found";
  return "verification_failed";
};

export const startRegister = async (req, res) => {
  const data = await otpService.startHostedRegister(
    req.validated.body,
    resolveBaseUrl(req)
  );
  return ApiResponse.send(res, 200, "Hosted OTP verification link generated", data);
};

export const startForgotPassword = async (req, res) => {
  const data = await otpService.startHostedForgotPassword(
    req.validated.body,
    resolveBaseUrl(req)
  );
  return ApiResponse.send(
    res,
    200,
    "If an account exists for that email, a password reset verification flow has been initiated.",
    data
  );
};

export const handleCallback = async (req, res) => {
  const frontend = resolveFrontendOrigin(req).replace(/\/+$/, "");
  try {
    const result = await otpService.completeHostedCallback(req.query);
    const flag = result.purpose === "forgot_password" ? "reset" : "register";
    return res.redirect(302, `${frontend}/login?verified=${flag}`);
  } catch (err) {
    const code = mapOtpErrorCode(err);
    return res.redirect(302, `${frontend}/login?otp_error=${code}`);
  }
};
