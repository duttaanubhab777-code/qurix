import { z } from "zod";
import {
  QUESTION_DOMAINS,
  QUESTION_DOMAIN_VALUES,
  QUESTION_TYPE_VALUES,
  QUESTION_NATURE_VALUES,
  LANGUAGE_VALUES,
  SCORING_STRATEGIES,
  SCORING_STRATEGY_VALUES,
  EVALUATION_MODES,
  EVALUATION_MODE_VALUES,
} from "../constants/question.constants.js";
import {
  BLUEPRINT_STATUS_VALUES,
  FALLBACK_STRATEGIES,
  FALLBACK_STRATEGY_VALUES,
} from "../constants/pattern.constants.js";
import { objectIdSchema, cataloguePaginationQueryFields } from "./common.validator.js";

const nullableTrimmed = (max = 80) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v));

const nullableObjectId = z
  .union([objectIdSchema, z.literal(""), z.null()])
  .optional()
  .transform((v) => (v === "" || v === undefined ? null : v));

const optionalNullableObjectId = z
  .union([objectIdSchema, z.literal(""), z.null()])
  .transform((v) => (v === "" ? null : v))
  .optional();

const optionalNullableTrimmed = (max = 80) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === "" ? null : v))
    .optional();

const difficultyMixSchema = z
  .object({
    easy: z.coerce.number().min(0).max(100).default(20),
    medium: z.coerce.number().min(0).max(100).default(40),
    hard: z.coerce.number().min(0).max(100).default(40),
  })
  .refine((m) => Math.abs(m.easy + m.medium + m.hard - 100) < 0.01, {
    message: "difficultyMix (easy + medium + hard) must sum to 100",
  });

const chapterWeightSchema = z.object({
  chapterId: objectIdSchema,
  minCount: z.coerce.number().int().min(0).optional().default(0),
  maxCount: z.coerce.number().int().min(1).nullable().optional().default(null),
});

const blueprintSectionSchema = z.object({
  key: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9_-]+$/),
  title: z.string().trim().min(2).max(150),
  order: z.coerce.number().int().min(0).optional().default(0),
  questionCount: z.coerce.number().int().min(1).max(300),
  attemptLimit: z.coerce.number().int().min(1).nullable().optional().default(null),
  sectionTimeLimitSec: z.coerce.number().int().min(30).nullable().optional().default(null),
  selectionRules: z.object({
    subjectIds: z.array(objectIdSchema).optional().default([]),
    chapterIds: z.array(objectIdSchema).optional().default([]),
    questionTypes: z.array(z.enum(QUESTION_TYPE_VALUES)).min(1),
    natures: z.array(z.enum(QUESTION_NATURE_VALUES)).optional().default([]),
    marksFilter: z.coerce.number().positive().nullable().optional().default(null),
    difficultyMix: difficultyMixSchema
      .optional()
      .default({ easy: 20, medium: 40, hard: 40 }),
    pyqMix: z
      .object({
        pyqRatio: z.coerce.number().min(0).max(100).nullable().optional().default(null),
        minYear: z.coerce.number().int().min(1950).max(2100).nullable().optional().default(null),
        maxYear: z.coerce.number().int().min(1950).max(2100).nullable().optional().default(null),
      })
      .optional()
      .default({ pyqRatio: null, minYear: null, maxYear: null }),
    chapterRules: z
      .object({
        maxPerChapter: z.coerce.number().int().min(1).nullable().optional().default(null),
        weightages: z.array(chapterWeightSchema).optional().default([]),
      })
      .optional()
      .default({ maxPerChapter: null, weightages: [] }),
    passageRules: z
      .object({
        allowPassages: z.boolean().optional().default(false),
        maxPassages: z.coerce.number().int().min(0).optional().default(0),
        atomicGroup: z.boolean().optional().default(true),
      })
      .optional()
      .default({ allowPassages: false, maxPassages: 0, atomicGroup: true }),
  }),
  marking: z.object({
    positive: z.coerce.number().min(0).default(4),
    negative: z.coerce.number().min(0).default(0),
    partial: z.coerce.number().min(0).optional().default(0),
    strategy: z
      .enum(SCORING_STRATEGY_VALUES)
      .optional()
      .default(SCORING_STRATEGIES.EXACT_MATCH),
  }),
  evaluationMode: z
    .enum(EVALUATION_MODE_VALUES)
    .optional()
    .default(EVALUATION_MODES.AUTO),
});

export const createBlueprintSchema = z.object({
  body: z.object({
    domain: z.enum(QUESTION_DOMAIN_VALUES).optional().default(QUESTION_DOMAINS.ACADEMIC),
    examId: nullableObjectId,
    categorySlug: z
      .string()
      .trim()
      .toLowerCase()
      .max(100)
      .nullable()
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    term: nullableTrimmed(40),
    classLevels: z.array(z.string().trim().min(1).max(20)).max(5).optional().default([]),
    title: z.string().trim().min(3).max(180),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(60)
      .regex(/^[A-Z0-9_-]+$/),
    version: z.coerce.number().int().min(1).optional().default(1),
    status: z.enum(BLUEPRINT_STATUS_VALUES).optional(),
    durationSeconds: z.coerce.number().int().min(60).max(21600),
    totalMarks: z.coerce.number().min(1),
    sections: z.array(blueprintSectionSchema).min(1),
    intelligencePolicy: z
      .object({
        avoidRecentlyAttemptedDays: z.coerce.number().int().min(0).max(365).optional().default(30),
        prioritizeWeakTopics: z.boolean().optional().default(true),
        mistakeRevisionRatio: z.coerce.number().min(0).max(50).optional().default(0),
        fallbackStrategy: z
          .enum(FALLBACK_STRATEGY_VALUES)
          .optional()
          .default(FALLBACK_STRATEGIES.RELAX_DIFFICULTY),
      })
      .optional(),
    instructions: z
      .object({
        supportedLanguages: z.array(z.enum(LANGUAGE_VALUES)).min(1).optional().default(["EN"]),
        preserveSubjectOrder: z.boolean().optional().default(true),
        shuffleQuestions: z.boolean().optional().default(true),
        shuffleOptions: z.boolean().optional().default(false),
        allowCalculator: z.boolean().optional().default(false),
        generalNotes: z.array(z.string().trim().max(300)).optional().default([]),
      })
      .optional(),
  }),
});

export const updateBlueprintSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      examId: optionalNullableObjectId,
      title: z.string().trim().min(3).max(180).optional(),
      term: optionalNullableTrimmed(40),
      classLevels: z.array(z.string().trim().min(1).max(20)).max(5).optional(),
      durationSeconds: z.coerce.number().int().min(60).max(21600).optional(),
      totalMarks: z.coerce.number().min(1).optional(),
      sections: z.array(blueprintSectionSchema).min(1).optional(),
      intelligencePolicy: z
        .object({
          avoidRecentlyAttemptedDays: z.coerce.number().int().min(0).max(365).optional(),
          prioritizeWeakTopics: z.boolean().optional(),
          mistakeRevisionRatio: z.coerce.number().min(0).max(50).optional(),
          fallbackStrategy: z.enum(FALLBACK_STRATEGY_VALUES).optional(),
        })
        .optional(),
      instructions: z
        .object({
          supportedLanguages: z.array(z.enum(LANGUAGE_VALUES)).min(1).optional(),
          preserveSubjectOrder: z.boolean().optional(),
          shuffleQuestions: z.boolean().optional(),
          shuffleOptions: z.boolean().optional(),
          allowCalculator: z.boolean().optional(),
          generalNotes: z.array(z.string().trim().max(300)).optional(),
        })
        .optional(),
    })
    .refine((d) => Object.keys(d).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const listBlueprintsSchema = z.object({
  query: z.object({
    domain: z.enum(QUESTION_DOMAIN_VALUES).optional(),
    examId: objectIdSchema.optional(),
    examIds: z.string().trim().max(600).optional(),
    classLevel: z.string().trim().min(1).max(20).optional(),
    categorySlug: z.string().trim().toLowerCase().max(100).optional(),
    term: z.string().trim().max(40).optional(),
    status: z.enum(BLUEPRINT_STATUS_VALUES).optional(),
    search: z.string().trim().max(100).optional(),
    ...cataloguePaginationQueryFields,
  }),
});

export const blueprintIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const updateBlueprintStatusSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    status: z.enum(BLUEPRINT_STATUS_VALUES),
  }),
});
