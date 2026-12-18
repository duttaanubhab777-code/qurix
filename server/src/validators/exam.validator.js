import { z } from "zod";
import { EXAM_CATEGORY_VALUES } from "../constants/exam.constants.js";
import {
  objectIdSchema,
  booleanQuerySchema,
  cataloguePaginationQueryFields,
} from "./common.validator.js";

const examCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Exam code must be at least 2 characters")
  .max(40, "Exam code cannot exceed 40 characters")
  .regex(
    /^[A-Z0-9_-]+$/,
    "Exam code can only contain uppercase letters, numbers, _ and -"
  );

export const createExamSchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Exam name must be at least 2 characters")
      .max(120, "Exam name cannot exceed 120 characters"),
    code: examCodeSchema,
    category: z.enum(EXAM_CATEGORY_VALUES),
    description: z.string().trim().max(500).optional().default(""),
    isActive: z.boolean().optional().default(true),
  }),
});

export const updateExamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      code: examCodeSchema.optional(),
      category: z.enum(EXAM_CATEGORY_VALUES).optional(),
      description: z.string().trim().max(500).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const listExamsSchema = z.object({
  query: z.object({
    category: z.enum(EXAM_CATEGORY_VALUES).optional(),
    isActive: booleanQuerySchema.optional(),
    active: booleanQuerySchema.optional(),
    search: z.string().trim().max(100).optional(),
    ...cataloguePaginationQueryFields,
  }),
});

export const examIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});
