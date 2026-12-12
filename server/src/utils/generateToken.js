import crypto from "node:crypto";
import { env, REFRESH_TOKEN_TTL_MS } from "../config/env.js";

export const hashToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

export const getRefreshExpiryDate = (ttlMs = REFRESH_TOKEN_TTL_MS) => {
  // Backward-compatible: if a small integer (<= 365) is passed, treat it as days
  const ms =
    typeof ttlMs === "number" && ttlMs > 0 && ttlMs <= 365
      ? ttlMs * 24 * 60 * 60 * 1000
      : Number(ttlMs) || REFRESH_TOKEN_TTL_MS;
  return new Date(Date.now() + ms);
};

const isCrossOriginRequest = (req) => {
  const origin = req?.headers?.origin;
  const host = req?.headers?.["x-forwarded-host"] || req?.get?.("host");
  if (!origin || !host) return false;
  try {
    return (
      new URL(origin).host.toLowerCase() !==
      String(host).split(",")[0].trim().toLowerCase()
    );
  } catch {
    return false;
  }
};

const isHttpsRequest = (req) =>
  Boolean(
    req?.secure ||
      String(req?.headers?.["x-forwarded-proto"] || "")
        .split(",")[0]
        .trim()
        .toLowerCase() === "https"
  );

/**
 * HttpOnly auth cookie options.
 * Uses Secure in production, HTTPS requests, or cross-origin SameSite=None mode
 * (allowing plain HTTP local dev on Safari/WebView without breaking cookies).
 */
export const getAuthCookieOptions = (maxAgeMs, req = null) => {
  const crossOrigin = isCrossOriginRequest(req);
  const secure = env.isProd || crossOrigin || isHttpsRequest(req);
  const opts = {
    httpOnly: true,
    secure,
    sameSite: crossOrigin ? "none" : "lax",
    path: "/",
  };
  if (typeof maxAgeMs === "number" && maxAgeMs > 0) {
    opts.maxAge = maxAgeMs;
  }
  return opts;
};
