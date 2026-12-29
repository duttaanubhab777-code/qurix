import { z } from "zod";
import { objectIdSchema } from "./common.validator.js";

const themeSchema = z
  .string()
  .trim()
  .transform((v) => v.toLowerCase())
  .pipe(z.enum(["light", "dark", "system"]));

const motionSchema = z
  .string()
  .trim()
  .transform((v) => v.toLowerCase())
  .pipe(z.enum(["auto", "full", "reduced"]));

export const updateProfileSchema = z.object({
  body: z
    .object({
      fullName: z.string().trim().min(2).max(80).optional(),
      phone: z.string().trim().nullable().optional(),
      avatarUrl: z
        .string()
        .trim()
        .url("Invalid avatar URL")
        .max(1000)
        .nullable()
        .optional(),
      classLevels: z.array(z.string().trim().min(1).max(20)).max(5).optional(),
      targetExamIds: z.array(objectIdSchema).max(10).optional(),
      curriculumProfile: z
        .object({
          boardId: objectIdSchema.nullable().optional(),
          classId: objectIdSchema.nullable().optional(),
          academicSessionId: objectIdSchema.nullable().optional(),
          curriculumVersionId: objectIdSchema.nullable().optional(),
        })
        .optional(),
      leaderboardOptOut: z.boolean().optional(),
      preferences: z
        .object({
          language: z.enum(["EN", "BN"]).optional(),
          theme: themeSchema.optional(),
          motion: motionSchema.optional(),
        })
        .optional(),
      onboarding: z
        .object({
          complete: z.boolean().optional(),
        })
        .optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: "At least one profile field is required",
    }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
  }),
});
