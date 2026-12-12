import crypto from "node:crypto";

export const hashToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

export const getRefreshExpiryDate = (days = 30) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000);

const isCrossOriginRequest = (req) => {
  const origin = req?.headers?.origin;
  const host = req?.headers?.["x-forwarded-host"] || req?.get?.("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() !== String(host).toLowerCase();
  } catch {
    return false;
  }
};

/**
 * Always HttpOnly + Secure cookies.
 * Uses SameSite=Lax for same-origin deployments (e.g. qurix.onrender.com) so mobile
 * browsers never block cookies, and SameSite=None when a separate origin calls the API.
 */
export const getAuthCookieOptions = (maxAgeMs, req = null) => {
  const crossOrigin = isCrossOriginRequest(req);
  const opts = {
    httpOnly: true,
    secure: true,
    sameSite: crossOrigin ? "none" : "lax",
    path: "/",
  };
  if (typeof maxAgeMs === "number" && maxAgeMs > 0) {
    opts.maxAge = maxAgeMs;
  }
  return opts;
};
