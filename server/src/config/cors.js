import cors from "cors";
import { env } from "./env.js";

const CAPACITOR_ORIGINS = [
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
];

const allowedOrigins = new Set([
  ...env.CLIENT_URL.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  ...CAPACITOR_ORIGINS,
]);

export const corsMiddleware = cors({
  origin(origin, callback) {
    // Allow non-browser clients (curl, health checks, mobile native requests)
    if (!origin) return callback(null, true);
    if (allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
});
