import crypto from "node:crypto";
import { env } from "../config/env.js";

export const hashToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

export const getRefreshExpiryDate = (days = 30) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000);

export const getAuthCookieOptions = (maxAgeMs) => {
  const isProd = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge: maxAgeMs,
    path: "/",
  };
};
