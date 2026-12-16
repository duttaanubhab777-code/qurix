import { z } from "zod";
import {
  ASSET_ROLE_VALUES,
  DIFFICULTY_LEVELS,
  DIFFICULTY_VALUES,
  LANGUAGES,
  LANGUAGE_VALUES,
} from "../constants/question.constants.js";
import {
  objectIdSchema,
  booleanQuerySchema,
  paginationQueryFields,
} from "./common.validator.js";

export const assetInputSchema = z.object({
  publicId: z.string().trim().min(1, "Asset publicId is required"),
  secureUrl: z.string().trim().url("Asset secureUrl must be a valid URL"),
  role: z.enum(ASSET_ROLE_VALUES).optional(),
  order: z.coerce.number().int().min(0).optional().default(0),
  width: z.coerce.number().int().positive().nullable().optional().default(null),
  height: z.coerce.number().int().positive().nullable().optional().default(null),
  altText: z.string().trim().max(300).optional().default(""),
  sha256: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-f0-9]{64}$/, "Asset sha256 must be a 64-character hex string")
    .nullable()
    .optional()
    .default(null),
  phash: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-f0-9]{16}$/, "Asset phash must be a 16-character hex string")
    .nullable()
    .optional()
    .default(null),
  ocrText: z.string().trim().max(4000).optional().default(""),
});

export const contentInputSchema = z
  .object({
    text: z.string().trim().optional().default(""),
    assets: z.array(assetInputSchema).max(10).optional().default([]),
  })
  .refine((c) => c.text.length > 0 || c.assets.length > 0, {
    message: "Content must include either non-empty text or at least one image asset",
  });

export const optionalContentInputSchema = z.object({
  text: z.string().trim().optional().default(""),
  assets: z.array(assetInputSchema).max(10).optional().default([]),
});

const nullableObjectIdSchema = z
  .union([objectIdSchema, z.literal(""), z.null()])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

const nullableTrimmedString = (max = 120) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v));

const optionalNullableObjectIdSchema = z
  .union([objectIdSchema, z.literal(""), z.null()])
  .transform((v) => (v === "" ? null : v))
  .optional();

const optionalNullableTrimmedString = (max = 120) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === "" ? null : v))
    .optional();

export const createPassageSchema = z.object({
  body: z.object({
    title: z.string().trim().max(200).optional().default(""),
    difficulty: z.enum(DIFFICULTY_VALUES).optional().default(DIFFICULTY_LEVELS.MEDIUM),
    language: z.enum(LANGUAGE_VALUES).optional().default(LANGUAGES.EN),
    translationGroupId: nullableTrimmedString(100),
    subjectId: nullableObjectIdSchema,
    chapterId: nullableObjectIdSchema,
    tags: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
    content: contentInputSchema,
  }),
});

export const updatePassageSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      title: z.string().trim().max(200).optional(),
      difficulty: z.enum(DIFFICULTY_VALUES).optional(),
      language: z.enum(LANGUAGE_VALUES).optional(),
      translationGroupId: optionalNullableTrimmedString(100),
      subjectId: optionalNullableObjectIdSchema,
      chapterId: optionalNullableObjectIdSchema,
      tags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
      content: contentInputSchema.optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const listPassagesSchema = z.object({
  query: z.object({
    subjectId: objectIdSchema.optional(),
    chapterId: objectIdSchema.optional(),
    difficulty: z.enum(DIFFICULTY_VALUES).optional(),
    language: z.enum(LANGUAGE_VALUES).optional(),
    translationGroupId: z.string().trim().max(100).optional(),
    tag: z.string().trim().max(60).optional(),
    hasQuestions: booleanQuerySchema.optional(),
    search: z.string().trim().max(120).optional(),
    ...paginationQueryFields,
  }),
});

export const getPassageSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  query: z.object({
    includeQuestions: booleanQuerySchema.optional().default(false),
    includeAnswer: booleanQuerySchema.optional().default(false),
  }),
});

export const passageIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});
