import cors from "cors";
import { env } from "./env.js";

const CAPACITOR_ORIGINS = [
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
];

const normalizeOrigin = (o) => String(o || "").trim().replace(/\/+$/, "").toLowerCase();

const allowedOrigins = new Set(
  [
    ...env.CLIENT_URL.split(",").map((origin) => origin.trim()).filter(Boolean),
    ...CAPACITOR_ORIGINS,
  ].map(normalizeOrigin)
);

const isSameHostOrigin = (origin, req) => {
  const host = req?.headers?.["x-forwarded-host"] || req?.get?.("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() === String(host).split(",")[0].trim().toLowerCase();
  } catch {
    return false;
  }
};

export const corsMiddleware = cors((req, callback) => {
  const origin = req.headers.origin;
  const baseOpts = {
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
  };

  // Allow non-browser clients (curl, health checks, native requests) and same-origin requests
  if (!origin || isSameHostOrigin(origin, req) || allowedOrigins.has(normalizeOrigin(origin))) {
    return callback(null, { ...baseOpts, origin: true });
  }

  return callback(new Error(`CORS blocked for origin: ${origin}`));
});
