import { z } from "zod";
import {
  objectIdSchema,
  booleanQuerySchema,
  paginationQueryFields,
} from "./common.validator.js";

const slugFormatSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(150)
  .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and -");

export const topicInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Topic title is required")
    .max(150, "Topic title cannot exceed 150 characters"),
  slug: slugFormatSchema.optional(),
});

// WBCHSE Semester term সবসময় অপশনাল (ফাঁকা স্ট্রিং হলে null হবে)
const optionalTermSchema = z
  .string()
  .trim()
  .max(40)
  .nullable()
  .optional()
  .transform((val) => (val === "" || val === undefined ? null : val));

export const createChapterSchema = z.object({
  body: z.object({
    subjectId: objectIdSchema,
    title: z
      .string()
      .trim()
      .min(2, "Chapter title must be at least 2 characters")
      .max(150, "Chapter title cannot exceed 150 characters"),
    slug: slugFormatSchema.optional(),
    classLevels: z
      .array(z.string().trim().min(1).max(30))
      .optional()
      .default([]),
    term: optionalTermSchema,
    order: z.coerce.number().int().min(0).optional().default(0),
    aliases: z.array(z.string().trim().min(1).max(150)).optional().default([]),
    topics: z.array(topicInputSchema).optional().default([]),
    isActive: z.boolean().optional().default(true),
    linkToSubjectBlueprints: z.boolean().optional().default(true),
  }),
});

export const updateChapterSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      subjectId: objectIdSchema.optional(),
    subjectIds: z.string().trim().max(600).optional(),
      title: z.string().trim().min(2).max(150).optional(),
      slug: slugFormatSchema.optional(),
      classLevels: z.array(z.string().trim().min(1).max(30)).optional(),
      term: z
        .string()
        .trim()
        .max(40)
        .nullable()
        .transform((val) => (val === "" ? null : val))
        .optional(),
      order: z.coerce.number().int().min(0).optional(),
      aliases: z.array(z.string().trim().min(1).max(150)).optional(),
      topics: z.array(topicInputSchema).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const listChaptersSchema = z.object({
  query: z.object({
    subjectId: objectIdSchema.optional(),
    classLevel: z.string().trim().min(1).max(30).optional(),
    term: z.string().trim().min(1).max(40).optional(),
    isActive: booleanQuerySchema.optional(),
    search: z.string().trim().max(100).optional(),
    page: paginationQueryFields.page,
    // একটি সাবজেক্টে ১০০+ চ্যাপ্টার থাকতে পারে, তাই সর্বোচ্চ ৫০০ পর্যন্ত অ্যালাউ করা হলো
    limit: z.coerce.number().int().min(1).max(500).default(50),
  }),
});

export const chapterIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const addChapterTopicSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: topicInputSchema,
});

export const removeChapterTopicSchema = z.object({
  params: z.object({
    id: objectIdSchema,
    topicSlug: slugFormatSchema,
  }),
});

export const mergeChapterSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z.object({
    targetChapterId: objectIdSchema,
  }),
});
