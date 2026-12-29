import { z } from "zod";
import {
  QUESTION_DOMAINS,
  QUESTION_DOMAIN_VALUES,
  QUESTION_TYPE_VALUES,
  DIFFICULTY_LEVELS,
  DIFFICULTY_VALUES,
  QUESTION_NATURE_VALUES,
  LANGUAGES,
  LANGUAGE_VALUES,
  QUESTION_STATUS_VALUES,
  SCORING_STRATEGIES,
  SCORING_STRATEGY_VALUES,
} from "../constants/question.constants.js";
import {
  objectIdSchema,
  booleanQuerySchema,
  paginationQueryFields,
} from "./common.validator.js";
import {
  contentInputSchema,
  optionalContentInputSchema,
} from "./passage.validator.js";

const nullableTrimmed = (max = 100) =>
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

const nullableIntInRange = (min, max) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.number().int().min(min).max(max).nullable()
  );

const optionalNullableTrimmed = (max = 100) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === "" ? null : v))
    .optional();

const optionalNullableObjectId = z
  .union([objectIdSchema, z.literal(""), z.null()])
  .transform((v) => (v === "" ? null : v))
  .optional();

const optionalNullableIntInRange = (min, max) =>
  z.preprocess(
    (v) => (v === undefined ? undefined : v === "" || v === null ? null : v),
    z.coerce.number().int().min(min).max(max).nullable().optional()
  );

const optionInputSchema = z.object({
  key: z.string().trim().toUpperCase().min(1).max(10),
  content: contentInputSchema,
});

const numericConfigInputSchema = z
  .object({
    allowDecimal: z.boolean().optional().default(false),
    decimalPlaces: z.coerce.number().int().min(0).max(4).optional().default(0),
    allowNegative: z.boolean().optional().default(false),
  })
  .optional()
  .default({ allowDecimal: false, decimalPlaces: 0, allowNegative: false });

const answerInputSchema = z
  .object({
    correctOptions: z
      .array(z.string().trim().toUpperCase().min(1).max(10))
      .optional()
      .default([]),
    numericValue: z.number().finite().nullable().optional().default(null),
    numericRange: z
      .object({
        min: z.number().finite().nullable().optional().default(null),
        max: z.number().finite().nullable().optional().default(null),
      })
      .optional()
      .default({ min: null, max: null }),
    tolerance: z.number().min(0).nullable().optional().default(null),
    unit: nullableTrimmed(40),
    textAnswer: nullableTrimmed(4000),
  })
  .optional()
  .default({});

const marksInputSchema = z
  .object({
    positive: z.number().min(0).optional().default(4),
    negative: z.number().min(0).optional().default(0),
    partial: z.number().min(0).optional().default(0),
    strategy: z
      .enum(SCORING_STRATEGY_VALUES)
      .optional()
      .default(SCORING_STRATEGIES.EXACT_MATCH),
  })
  .optional();

const solutionInputSchema = z
  .object({
    hint: z.string().trim().max(500).optional().default(""),
    content: optionalContentInputSchema.optional().default({ text: "", assets: [] }),
  })
  .optional()
  .default({ hint: "", content: { text: "", assets: [] } });

const academicMetaInputSchema = z
  .object({
    classLevels: z.array(z.string().trim().min(1).max(30)).optional().default([]),
    boardIds: z.array(objectIdSchema).optional().default([]),
    examIds: z.array(objectIdSchema).optional().default([]),
    term: nullableTrimmed(40),
  })
  .optional()
  .default({ classLevels: [], boardIds: [], examIds: [], term: null });

const pyqSourceInputSchema = z
  .object({
    isPyq: z.boolean().optional().default(false),
    examCode: z
      .string()
      .trim()
      .toUpperCase()
      .max(40)
      .nullable()
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : v)),
    year: nullableIntInRange(1950, 2100).optional().default(null),
    shift: nullableTrimmed(80),
    reference: z.string().trim().max(200).optional().default(""),
  })
  .optional()
  .default({ isPyq: false, examCode: null, year: null, shift: null, reference: "" });

const baseQuestionBodyFields = {
  domain: z.enum(QUESTION_DOMAIN_VALUES),
  type: z.enum(QUESTION_TYPE_VALUES),
  difficulty: z.enum(DIFFICULTY_VALUES).optional().default(DIFFICULTY_LEVELS.MEDIUM),
  nature: z.enum(QUESTION_NATURE_VALUES).nullable().optional().default(null),
  language: z.enum(LANGUAGE_VALUES).optional().default(LANGUAGES.EN),
  translationGroupId: nullableTrimmed(100),
  passageId: nullableObjectId,
  passageOrder: nullableIntInRange(1, 10000).optional().default(null),
  topicSlug: z
    .string()
    .trim()
    .toLowerCase()
    .max(150)
    .nullable()
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  tags: z.array(z.string().trim().min(1).max(60)).max(25).optional().default([]),
  estimatedTimeSec: z.coerce.number().int().min(5).max(3600).optional().default(60),
  content: contentInputSchema,
  options: z.array(optionInputSchema).max(10).optional().default([]),
  numericConfig: numericConfigInputSchema,
  answer: answerInputSchema,
  marks: marksInputSchema,
  solution: solutionInputSchema,
  status: z.enum(QUESTION_STATUS_VALUES).optional(),
  allowDuplicate: z.boolean().optional().default(false),

  // ACADEMIC fields
  subjectId: objectIdSchema.optional(),
  chapterId: objectIdSchema.optional(),
  academic: academicMetaInputSchema,
  source: pyqSourceInputSchema,

  // NON_ACADEMIC fields
  categorySlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, "categorySlug can only contain lowercase letters, numbers, and -")
    .optional(),
  metadata: z.record(z.string().trim(), z.string().trim().max(200)).optional(),
};

export const createQuestionBodySchema = z
  .object(baseQuestionBodyFields)
  .superRefine((data, ctx) => {
    if (data.domain === QUESTION_DOMAINS.ACADEMIC) {
      if (!data.subjectId) {
        ctx.addIssue({
          code: "custom",
          path: ["subjectId"],
          message: "subjectId is required for ACADEMIC questions",
        });
      }
      if (!data.chapterId) {
        ctx.addIssue({
          code: "custom",
          path: ["chapterId"],
          message: "chapterId is required for ACADEMIC questions",
        });
      }
    } else if (data.domain === QUESTION_DOMAINS.NON_ACADEMIC) {
      if (!data.categorySlug) {
        ctx.addIssue({
          code: "custom",
          path: ["categorySlug"],
          message: "categorySlug is required for NON_ACADEMIC questions",
        });
      }
    }

    if (data.passageOrder && !data.passageId) {
      ctx.addIssue({
        code: "custom",
        path: ["passageOrder"],
        message: "passageOrder can only be set when passageId is provided",
      });
    }
  });

export const createQuestionSchema = z.object({
  body: createQuestionBodySchema,
});

export const updateQuestionSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      type: z.enum(QUESTION_TYPE_VALUES).optional(),
      difficulty: z.enum(DIFFICULTY_VALUES).optional(),
      nature: z.enum(QUESTION_NATURE_VALUES).nullable().optional(),
      language: z.enum(LANGUAGE_VALUES).optional(),
      translationGroupId: optionalNullableTrimmed(100),
      passageId: optionalNullableObjectId,
      passageOrder: optionalNullableIntInRange(1, 10000),
      topicSlug: z
        .string()
        .trim()
        .toLowerCase()
        .max(150)
        .nullable()
        .transform((v) => (v === "" ? null : v))
        .optional(),
      tags: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
      estimatedTimeSec: z.coerce.number().int().min(5).max(3600).optional(),
      content: contentInputSchema.optional(),
      options: z.array(optionInputSchema).max(10).optional(),
      numericConfig: z
        .object({
          allowDecimal: z.boolean().optional(),
          decimalPlaces: z.coerce.number().int().min(0).max(4).optional(),
          allowNegative: z.boolean().optional(),
        })
        .optional(),
      answer: z
        .object({
          correctOptions: z.array(z.string().trim().toUpperCase().min(1).max(10)).optional(),
          numericValue: z.number().finite().nullable().optional(),
          numericRange: z
            .object({
              min: z.number().finite().nullable().optional(),
              max: z.number().finite().nullable().optional(),
            })
            .optional(),
          tolerance: z.number().min(0).nullable().optional(),
          unit: optionalNullableTrimmed(40),
          textAnswer: optionalNullableTrimmed(4000),
        })
        .optional(),
      marks: marksInputSchema,
      solution: z
        .object({
          hint: z.string().trim().max(500).optional(),
          content: optionalContentInputSchema.optional(),
        })
        .optional(),
      status: z.enum(QUESTION_STATUS_VALUES).optional(),
      allowDuplicate: z.boolean().optional(),

      // ACADEMIC updates
      subjectId: objectIdSchema.optional(),
      chapterId: objectIdSchema.optional(),
      academic: z
        .object({
          classLevels: z.array(z.string().trim().min(1).max(30)).optional(),
          boardIds: z.array(objectIdSchema).optional(),
          examIds: z.array(objectIdSchema).optional(),
          term: optionalNullableTrimmed(40),
        })
        .optional(),
      source: z
        .object({
          isPyq: z.boolean().optional(),
          examCode: z
            .string()
            .trim()
            .toUpperCase()
            .max(40)
            .nullable()
            .transform((v) => (v === "" ? null : v))
            .optional(),
          year: optionalNullableIntInRange(1950, 2100),
          shift: optionalNullableTrimmed(80),
          reference: z.string().trim().max(200).optional(),
        })
        .optional(),

      // NON_ACADEMIC updates
      categorySlug: z
        .string()
        .trim()
        .toLowerCase()
        .min(2)
        .max(100)
        .regex(/^[a-z0-9-]+$/)
        .optional(),
      metadata: z.record(z.string().trim(), z.string().trim().max(200)).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const listQuestionsSchema = z.object({
  query: z.object({
    domain: z.enum(QUESTION_DOMAIN_VALUES).optional(),
    type: z.enum(QUESTION_TYPE_VALUES).optional(),
    difficulty: z.enum(DIFFICULTY_VALUES).optional(),
    nature: z.enum(QUESTION_NATURE_VALUES).optional(),
    language: z.enum(LANGUAGE_VALUES).optional(),
    translationGroupId: z.string().trim().max(100).optional(),
    passageId: objectIdSchema.optional(),
    subjectId: objectIdSchema.optional(),
    chapterId: objectIdSchema.optional(),
    topicSlug: z.string().trim().toLowerCase().max(150).optional(),
    examId: objectIdSchema.optional(),
    boardId: objectIdSchema.optional(),
    curriculumVersionId: objectIdSchema.optional(),
    curriculumSubjectId: objectIdSchema.optional(),
    curriculumChapterId: objectIdSchema.optional(),
    examRole: z.enum(["SYLLABUS_ELIGIBLE", "PAST_PAPER", "PRACTICE_POOL", "COMPETITIVE_TAG"]).optional(),
    classLevel: z.string().trim().max(30).optional(),
    term: z.string().trim().max(40).optional(),
    isPyq: booleanQuerySchema.optional(),
    examCode: z.string().trim().toUpperCase().max(40).optional(),
    pyqYear: z.coerce.number().int().min(1950).max(2100).optional(),
    minYear: z.coerce.number().int().min(1950).max(2100).optional(),
    maxYear: z.coerce.number().int().min(1950).max(2100).optional(),
    categorySlug: z.string().trim().toLowerCase().max(100).optional(),
    tag: z.string().trim().max(60).optional(),
    status: z.enum(QUESTION_STATUS_VALUES).optional(),
    search: z.string().trim().max(120).optional(),
    includeAnswer: booleanQuerySchema.optional().default(false),
    ...paginationQueryFields,
  }),
});

export const getQuestionSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  query: z.object({
    includeAnswer: booleanQuerySchema.optional().default(false),
  }),
});

export const questionIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const reviewQuestionSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      action: z.enum(["SUBMIT", "APPROVE", "REJECT", "ARCHIVE", "RESTORE_DRAFT"]),
      reviewNotes: z.string().trim().max(1000).optional().default(""),
    })
    .superRefine((data, ctx) => {
      if (data.action === "REJECT" && data.reviewNotes.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["reviewNotes"],
          message: "reviewNotes is required when rejecting a question",
        });
      }
    }),
});

export const bulkReviewQuestionsSchema = z.object({
  body: z
    .object({
      questionIds: z.array(objectIdSchema).min(1).max(100),
      action: z.enum(["APPROVE", "REJECT", "ARCHIVE"]),
      reviewNotes: z.string().trim().max(1000).optional().default(""),
    })
    .superRefine((data, ctx) => {
      if (data.action === "REJECT" && data.reviewNotes.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["reviewNotes"],
          message: "reviewNotes is required when rejecting questions",
        });
      }
    }),
});

export const checkDuplicateQuestionSchema = z.object({
  body: z.object({
    domain: z.enum(QUESTION_DOMAIN_VALUES),
    type: z.enum(QUESTION_TYPE_VALUES),
    language: z.enum(LANGUAGE_VALUES).optional().default(LANGUAGES.EN),
    content: contentInputSchema,
    options: z.array(optionInputSchema).max(10).optional().default([]),
  }),
});

export const bulkCreateQuestionsSchema = z.object({
  body: z.object({
    idempotencyKey: z.string().trim().max(120).optional(),
    items: z.array(z.unknown()).min(1).max(200),
  }),
});

export const bulkAssignSpotlightSchema = z.object({
  body: z.object({
    questionIds: z.array(objectIdSchema).min(1).max(200),
    categorySlug: z.string().trim().toLowerCase().min(1).max(100),
    topicSlug: z
      .string()
      .trim()
      .toLowerCase()
      .max(120)
      .nullable()
      .transform((v) => (v === "" ? null : v)),
  }),
});
