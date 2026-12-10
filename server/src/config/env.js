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

    // কমা-সেপারেটেড অরিজিন, যেমন: http://localhost:5173,https://qurix.onrender.com
    CLIENT_URL: z.string().default("http://localhost:5173"),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

    JWT_ACCESS_SECRET: z
        .string()
        .min(16, "JWT_ACCESS_SECRET must be at least 16 chars"),
    JWT_REFRESH_SECRET: z
        .string()
        .min(16, "JWT_REFRESH_SECRET must be at least 16 chars"),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),

    // Email Sender Hosted OTP (Zero-Proxy)
    EMAIL_SENDER_OTP_KEY: z.string().default(""),
    EMAIL_SENDER_OTP_BASE: z
        .string()
        .default("https://email-sender-vercel-otp.vercel.app/api/v1/otp"),
    APP_DOMAIN: z.string().default("localhost"),

    // Cloudinary (পরে ইমেজ আপলোডের সময় লাগবে)
    CLOUDINARY_CLOUD_NAME: z.string().default(""),
    CLOUDINARY_API_KEY: z.string().default(""),
    CLOUDINARY_API_SECRET: z.string().default("")
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    console.error(
        "Invalid environment variables:",
        parsed.error.flatten().fieldErrors
    );
    process.exit(1);
}

export const env = Object.freeze(parsed.data);
