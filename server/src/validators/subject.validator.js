import { z } from "zod";
import {
  objectIdSchema,
  booleanQuerySchema,
  cataloguePaginationQueryFields,
} from "./common.validator.js";

const subjectSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(100)
  .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and -");

const subjectCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Subject code must be at least 2 characters")
  .max(20, "Subject code cannot exceed 20 characters")
  .regex(
    /^[A-Z0-9_-]+$/,
    "Subject code can only contain uppercase letters, numbers, _ and -"
  );

export const createSubjectSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Subject name must be at least 2 characters")
      .max(100, "Subject name cannot exceed 100 characters"),
    slug: subjectSlugSchema.optional(),
    code: subjectCodeSchema,
    isActive: z.boolean().optional().default(true),
  }),
});

export const updateSubjectSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      slug: subjectSlugSchema.optional(),
      code: subjectCodeSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const listSubjectsSchema = z.object({
  query: z.object({
    isActive: booleanQuerySchema.optional(),
    search: z.string().trim().max(100).optional(),
    classLevel: z.string().trim().min(1).max(30).optional(),
    ...cataloguePaginationQueryFields,
  }),
});

export const subjectIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});
