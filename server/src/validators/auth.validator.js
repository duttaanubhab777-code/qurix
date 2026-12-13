import { z } from "zod";
import { platformSchema } from "./common.validator.js";

export const registerSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, "Username must be at least 3 characters")
      .max(30)
      .regex(
        /^[a-z0-9_-]+$/,
        "Username can only contain lowercase letters, numbers, underscores, and dashes"
      ),
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    phone: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
    avatarUrl: z
      .string()
      .trim()
      .url("Invalid avatar URL")
      .max(1000)
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72, "Password cannot exceed 72 characters"),
    classLevels: z.array(z.string().trim()).optional().default([]),
    platform: platformSchema.optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    // ইউজারনেম অথবা ইমেইল—যেকোনো একটা দিলেই লগইন হবে
    identifier: z.string().trim().toLowerCase().min(3, "Email or username is required"),
    password: z.string().min(1, "Password is required"),
    platform: platformSchema.optional(),
  }),
});

export const refreshTokenSchema = z.object({
  body: z
    .object({
      refreshToken: z.string().min(1).optional(),
    })
    .optional()
    .default({}),
});
