import { z } from "zod";
import { objectIdSchema } from "./common.validator.js";

export const updateProfileSchema = z.object({
  body: z
    .object({
      fullName: z.string().trim().min(2).max(80).optional(),
      phone: z.string().trim().nullable().optional(),
      classLevels: z.array(z.string().trim().min(1).max(20)).max(5).optional(),
      targetExamIds: z.array(objectIdSchema).max(10).optional(),
      preferences: z
        .object({
          language: z.enum(["EN", "BN"]).optional(),
          theme: z.enum(["LIGHT", "DARK", "SYSTEM"]).optional(),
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
