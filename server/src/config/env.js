import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),

  CLIENT_URL: z.string().default("http://localhost:5173"),
  SUPER_ADMIN_EMAILS: z.string().default(""),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16, "JWT_ACCESS_SECRET must be at least 16 chars"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16, "JWT_REFRESH_SECRET must be at least 16 chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),
  MAX_SESSIONS_PER_USER: z.coerce.number().int().positive().default(10),

  ENABLE_CAPACITOR_ORIGINS: z
    .union([z.boolean(), z.string()])
    .default(false)
    .transform((v) => v === true || String(v).toLowerCase() === "true"),

  OCR_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
  // Production only: above this RSS (MB) new OCR work is refused and idle OCR workers are freed.
  OCR_MEMORY_LIMIT_MB: z.coerce.number().int().min(200).max(4096).default(400),

  EMAIL_SENDER_OTP_KEY: z.string().default(""),
  EMAIL_SENDER_OTP_BASE: z
    .string()
    .default("https://email-sender-vercel-otp.vercel.app/api/v1/otp"),
  APP_DOMAIN: z.string().default("localhost"),
  SYNC_VERIFY_TOKEN: z.string().default(""),

  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  ERROR_WEBHOOK_URL: z.string().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid environment variables:",
    parsed.error.flatten().fieldErrors
  );
  process.exit(1);
}

/**
 * Parses JWT-style duration strings (e.g. "15m", "2h", "7d", "30d", "3600s") to milliseconds.
 */
export const parseDurationToMs = (raw, fallbackMs) => {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw * 1000;
  }
  const str = String(raw || "").trim().toLowerCase();
  const match = str.match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d)?$/);
  if (!match) return fallbackMs;
  const val = Number(match[1]);
  const unit = match[2] || "s";
  const mult = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  }[unit];
  return Math.max(1000, Math.round(val * mult));
};

const getSuperAdminEmailSet = () => {
  const raw =
    process.env.SUPER_ADMIN_EMAILS !== undefined
      ? process.env.SUPER_ADMIN_EMAILS
      : parsed.data.SUPER_ADMIN_EMAILS;
  return new Set(
    String(raw || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
};

export const getSuperAdminBootstrapEmails = () => [...getSuperAdminEmailSet()];

export const isSuperAdminBootstrapEmail = (email) =>
  Boolean(email && getSuperAdminEmailSet().has(String(email).trim().toLowerCase()));

export const ACCESS_TOKEN_TTL_MS = parseDurationToMs(
  parsed.data.JWT_ACCESS_EXPIRES_IN,
  15 * 60 * 1000
);

export const REFRESH_TOKEN_TTL_MS = parseDurationToMs(
  parsed.data.JWT_REFRESH_EXPIRES_IN,
  30 * 24 * 60 * 60 * 1000
);

export const env = Object.freeze({
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === "production",
  isTest: parsed.data.NODE_ENV === "test",
});
