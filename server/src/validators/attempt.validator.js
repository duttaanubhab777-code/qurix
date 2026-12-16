import { z } from "zod";
import { QUESTION_DOMAIN_VALUES } from "../constants/question.constants.js";
import {
  objectIdSchema,
  platformSchema,
  paginationQueryFields,
} from "./common.validator.js";

const responsePayloadSchema = z.object({
  questionId: objectIdSchema,
  sectionKey: z.string().trim().toUpperCase().min(1).max(40).optional(),
  selectedOptions: z
    .array(z.string().trim().toUpperCase().min(1).max(10))
    .max(10)
    .optional()
    .default([]),
  numericalAnswer: z.number().finite().nullable().optional().default(null),
  textAnswer: z.string().trim().max(10000).nullable().optional().default(null),
  answerSheetUrls: z
    .array(z.string().trim().url())
    .max(10)
    .optional()
    .default([]),
  markedForReview: z.boolean().optional().default(false),
  timeSpentSec: z.coerce.number().int().min(0).max(86400).optional().default(0),
  seq: z.coerce.number().int().min(0).optional(),
  clientUpdatedAt: z.union([z.string(), z.number(), z.date()]).optional(),
});

export const startAttemptSchema = z.object({
  body: z.object({
    testId: objectIdSchema,
    platform: platformSchema.optional(),
  }),
});

export const saveResponseSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: responsePayloadSchema,
});

export const saveBulkResponsesSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    responses: z.array(responsePayloadSchema).min(1).max(300),
  }),
});

export const submitAttemptSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      responses: z.array(responsePayloadSchema).max(300).optional(),
      autoSubmitReason: z.string().trim().max(120).optional(),
    })
    .optional()
    .default({}),
});

export const proctoringEventSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    eventType: z.enum([
      "TAB_SWITCH",
      "FULLSCREEN_EXIT",
      "WINDOW_BLUR",
      "SCREENSHOT_ATTEMPT",
      "SPLIT_SCREEN",
      "FLOATING_WINDOW",
      "CALL_OR_BACKGROUND",
    ]),
  }),
});

export const attemptIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const gradeManualResponsesSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    grades: z
      .array(
        z.object({
          questionId: objectIdSchema,
          manualMarksAwarded: z.coerce.number().min(0),
        })
      )
      .min(1),
  }),
});

export const listPendingGradingSchema = z.object({
  query: z.object({
    ...paginationQueryFields,
  }),
});

export const listResultsSchema = z.object({
  query: z.object({
    domain: z.enum(QUESTION_DOMAIN_VALUES).optional(),
    ...paginationQueryFields,
  }),
});

export const resultIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const startSectionSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    sectionKey: z.string().trim().toUpperCase().min(1).max(40),
  }),
});
