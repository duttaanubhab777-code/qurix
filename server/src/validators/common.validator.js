import { z } from "zod";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId format");

export const platformSchema = z
  .enum(["WEB", "ANDROID_APP", "PWA"])
  .default("WEB");
