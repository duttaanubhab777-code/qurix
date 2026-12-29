import { z } from "zod";
import {
  QUESTION_DOMAINS,
  QUESTION_DOMAIN_VALUES,
  QUESTION_TYPE_VALUES,
  LANGUAGES,
  LANGUAGE_VALUES,
  EVALUATION_MODES,
  EVALUATION_MODE_VALUES,
  SCORING_STRATEGIES,
  SCORING_STRATEGY_VALUES,
} from "../constants/question.constants.js";
import {
  TEST_KINDS,
  TEST_KIND_VALUES,
  FALLBACK_STRATEGIES,
  FALLBACK_STRATEGY_VALUES,
} from "../constants/pattern.constants.js";
import {
  objectIdSchema,
  booleanQuerySchema,
  paginationQueryFields,
} from "./common.validator.js";

export const generateAutoTestSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(3).max(180).optional(),
      blueprintId: objectIdSchema.optional(),
      domain: z.enum(QUESTION_DOMAIN_VALUES).optional().default(QUESTION_DOMAINS.ACADEMIC),
      testKind: z.enum(TEST_KIND_VALUES).optional().default(TEST_KINDS.CHAPTER_WISE),
      language: z.enum([...LANGUAGE_VALUES, "ALL"]).optional().default(LANGUAGES.EN),

      // কাস্টম প্র্যাকটিস/মক টেস্ট ফিল্টার (blueprintId না থাকলে)
      examId: objectIdSchema.optional(),
      boardId: objectIdSchema.optional(),
      classId: objectIdSchema.optional(),
      academicSessionId: objectIdSchema.optional(),
      curriculumVersionId: objectIdSchema.optional(),
      curriculumSubjectIds: z.array(objectIdSchema).optional().default([]),
      curriculumChapterIds: z.array(objectIdSchema).optional().default([]),
      includeArchivedCurriculum: z.boolean().optional().default(false),
      subjectIds: z.array(objectIdSchema).optional().default([]),
      chapterIds: z.array(objectIdSchema).optional().default([]),
      topicSlugs: z.array(z.string().trim().toLowerCase().min(1)).optional().default([]),
      categorySlug: z.string().trim().toLowerCase().max(100).optional(),
      categorySlugs: z.array(z.string().trim().toLowerCase().min(1).max(100)).optional().default([]),
      classLevels: z.array(z.string().trim().min(1).max(20)).max(5).optional().default([]),
      classLevel: z.string().trim().min(1).max(20).optional(),
      questionTypes: z.array(z.enum(QUESTION_TYPE_VALUES)).optional().default([]),
      isPyq: z.boolean().optional(),
      years: z.array(z.coerce.number().int().min(1950).max(2100)).optional().default([]),
      questionCount: z.coerce.number().int().min(1).max(200).optional().default(15),
      durationSeconds: z.coerce.number().int().min(60).max(21600).optional(),
      difficultyMix: z
        .object({
          easy: z.coerce.number().min(0).max(100).default(20),
          medium: z.coerce.number().min(0).max(100).default(40),
          hard: z.coerce.number().min(0).max(100).default(40),
        })
        .refine((m) => Math.abs(m.easy + m.medium + m.hard - 100) < 0.01, {
          message: "difficultyMix must sum to 100",
        })
        .optional()
        .default({ easy: 20, medium: 40, hard: 40 }),
      fallbackStrategy: z
        .enum(FALLBACK_STRATEGY_VALUES)
        .optional()
        .default(FALLBACK_STRATEGIES.RELAX_REPEAT),
      isPublic: z.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
      if (!data.blueprintId) {
        if (
          data.domain === QUESTION_DOMAINS.ACADEMIC &&
          data.subjectIds.length === 0 &&
          data.chapterIds.length === 0 &&
          !data.examId &&
          !data.curriculumVersionId
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["subjectIds"],
            message:
              "Provide blueprintId or at least one filter (examId, subjectIds, or chapterIds)",
          });
        }
        if (
          data.domain === QUESTION_DOMAINS.NON_ACADEMIC &&
          !data.categorySlug &&
          (!data.categorySlugs || data.categorySlugs.length === 0)
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["categorySlug"],
            message: "categorySlug is required for NON_ACADEMIC auto test",
          });
        }
      }
    }),
});

export const createManualTestSchema = z.object({
  body: z.object({
    title: z.string().trim().min(3).max(180),
    domain: z.enum(QUESTION_DOMAIN_VALUES).optional().default(QUESTION_DOMAINS.ACADEMIC),
    testKind: z.enum(TEST_KIND_VALUES).optional().default(TEST_KINDS.CURATED_PAPER),
    language: z.enum(LANGUAGE_VALUES).optional().default(LANGUAGES.EN),
    durationSeconds: z.coerce.number().int().min(60).max(21600),
    isPublic: z.boolean().optional().default(true),
    sections: z
      .array(
        z.object({
          key: z
            .string()
            .trim()
            .toUpperCase()
            .min(2)
            .max(40)
            .regex(/^[A-Z0-9_-]+$/),
          title: z.string().trim().min(2).max(150),
          order: z.coerce.number().int().min(0).optional().default(0),
          attemptLimit: z.coerce.number().int().min(1).nullable().optional().default(null),
          sectionTimeLimitSec: z.coerce.number().int().min(30).nullable().optional().default(null),
          evaluationMode: z
            .enum(EVALUATION_MODE_VALUES)
            .optional()
            .default(EVALUATION_MODES.AUTO),
          markingOverride: z
            .object({
              positive: z.coerce.number().min(0),
              negative: z.coerce.number().min(0).default(0),
              partial: z.coerce.number().min(0).optional().default(0),
              strategy: z
                .enum(SCORING_STRATEGY_VALUES)
                .optional()
                .default(SCORING_STRATEGIES.EXACT_MATCH),
            })
            .optional(),
          questionIds: z.array(objectIdSchema).min(1),
        })
      )
      .min(1),
  }),
});

export const listTestsSchema = z.object({
  query: z.object({
    domain: z.enum(QUESTION_DOMAIN_VALUES).optional(),
    testKind: z.enum(TEST_KIND_VALUES).optional(),
    language: z.enum(LANGUAGE_VALUES).optional(),
    isPublic: booleanQuerySchema.optional(),
    mine: booleanQuerySchema.optional(),
    search: z.string().trim().max(120).optional(),
    ...paginationQueryFields,
  }),
});

export const testIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});
