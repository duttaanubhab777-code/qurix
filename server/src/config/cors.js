import cors from "cors";
import { env } from "./env.js";
import { ApiError } from "../utils/ApiError.js";

const CAPACITOR_ORIGINS = [
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
];

export const normalizeOrigin = (o) =>
  String(o || "")
    .trim()
    .replace(/\/+$/, "")
    .toLowerCase();

const allowedOrigins = new Set(
  [
    ...env.CLIENT_URL.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    ...(env.ENABLE_CAPACITOR_ORIGINS ? CAPACITOR_ORIGINS : []),
  ].map(normalizeOrigin)
);

export const isSameHostOrigin = (origin, req) => {
  const host = req?.headers?.["x-forwarded-host"] || req?.get?.("host");
  if (!origin || !host) return false;
  try {
    return (
      new URL(origin).host.toLowerCase() ===
      String(host).split(",")[0].trim().toLowerCase()
    );
  } catch {
    return false;
  }
};

export const isAllowedOrigin = (origin, req) => {
  if (!origin) return true;
  return isSameHostOrigin(origin, req) || allowedOrigins.has(normalizeOrigin(origin));
};

export const corsMiddleware = cors((req, callback) => {
  const origin = req.headers.origin;
  const baseOpts = {
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "Idempotency-Key"],
  };

  if (isAllowedOrigin(origin, req)) {
    return callback(null, { ...baseOpts, origin: true });
  }

  return callback(ApiError.forbidden(`CORS blocked for origin: ${origin}`));
});
