import { z } from "zod";
import {
  FUN_ARENA_ACCENTS,
  FUN_SPOTLIGHT_KINDS,
} from "../models/fun-arena.model.js";
import { objectIdSchema, booleanQuerySchema } from "./common.validator.js";

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9-]+$/, "Slug can only contain lowercase letters, numbers, and hyphens");

export const spotlightInputSchema = z.object({
  title: z.string().trim().min(1, "Spotlight title is required").max(120),
  slug: slugSchema.optional(),
  kind: z.enum(FUN_SPOTLIGHT_KINDS).optional().default("topic"),
  year: z.coerce.number().int().min(1900).max(2100).nullable().optional().default(null),
  order: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const listFunArenasSchema = z.object({
  query: z.object({
    includeInactive: booleanQuerySchema.optional(),
    search: z.string().trim().max(100).optional(),
  }),
});

export const funArenaSlugParamSchema = z.object({
  params: z.object({
    slug: slugSchema,
  }),
});

export const funArenaIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const createFunArenaSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Arena name must be at least 2 characters").max(100),
    slug: slugSchema.optional(),
    icon: z.string().trim().min(1).max(24).optional().default("🎬"),
    accent: z.enum(FUN_ARENA_ACCENTS).optional().default("violet"),
    tagline: z.string().trim().max(200).optional().default(""),
    order: z.coerce.number().int().min(0).optional().default(0),
    isActive: z.boolean().optional().default(true),
    spotlights: z.array(spotlightInputSchema).optional().default([]),
  }),
});

export const updateFunArenaSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      slug: slugSchema.optional(),
      icon: z.string().trim().min(1).max(24).optional(),
      accent: z.enum(FUN_ARENA_ACCENTS).optional(),
      tagline: z.string().trim().max(200).optional(),
      order: z.coerce.number().int().min(0).optional(),
      isActive: z.boolean().optional(),
      spotlights: z.array(spotlightInputSchema).optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const addSpotlightSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: spotlightInputSchema,
});

export const updateSpotlightSchema = z.object({
  params: z.object({
    id: objectIdSchema,
    slug: slugSchema,
  }),
  body: z
    .object({
      title: z.string().trim().min(1).max(120).optional(),
      kind: z.enum(FUN_SPOTLIGHT_KINDS).optional(),
      year: z.coerce.number().int().min(1900).max(2100).nullable().optional(),
      order: z.coerce.number().int().min(0).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const deleteSpotlightSchema = z.object({
  params: z.object({
    id: objectIdSchema,
    slug: slugSchema,
  }),
});
