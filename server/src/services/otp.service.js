import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";

const ensureOtpConfig = () => {
  if (!env.EMAIL_SENDER_OTP_KEY) {
    throw ApiError.badRequest(
      "Email Sender OTP is not configured yet. Set EMAIL_SENDER_OTP_KEY in server/.env."
    );
  }
};

/**
 * Email Sender Zero-Proxy Hosted Verify OTP — Send OTP
 */
export const sendHostedOtp = async ({ email, purpose = "VERIFY_EMAIL" }) => {
  ensureOtpConfig();

  const base = env.EMAIL_SENDER_OTP_BASE.replace(/\/+$/, "");
  const res = await fetch(`${base}/send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": env.EMAIL_SENDER_OTP_KEY,
    },
    body: JSON.stringify({
      email: String(email).trim().toLowerCase(),
      appName: "Qurix",
      purpose,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw ApiError.badRequest(data?.message || "Could not send OTP via Email Sender");
  }

  return { sent: true, email, providerResponse: data };
};

/**
 * Email Sender Zero-Proxy Hosted Verify OTP — Verify OTP
 */
export const verifyHostedOtp = async ({ email, otp }) => {
  ensureOtpConfig();

  const base = env.EMAIL_SENDER_OTP_BASE.replace(/\/+$/, "");
  const res = await fetch(`${base}/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": env.EMAIL_SENDER_OTP_KEY,
    },
    body: JSON.stringify({
      email: String(email).trim().toLowerCase(),
      otp: String(otp).trim(),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.verified === false) {
    throw ApiError.badRequest(data?.message || "Invalid or expired OTP");
  }

  return { verified: true, email };
};
