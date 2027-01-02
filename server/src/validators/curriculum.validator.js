import { z } from "zod";
import {
  BOARD_TYPE_VALUES,
  BOARD_STATUS_VALUES,
  ACADEMIC_SESSION_STATUS_VALUES,
  CURRICULUM_VERSION_STATUS_VALUES,
  SUBJECT_CATEGORY_VALUES,
  MAPPING_STATUS_VALUES,
  VERIFICATION_STATUS_VALUES,
  QUESTION_EXAM_ROLE_VALUES,
} from "../constants/curriculum.constants.js";
import { objectIdSchema, booleanQuerySchema, paginationQueryFields } from "./common.validator.js";

const isSafeHttpUrl = (val) => {
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const safeHttpUrlSchema = (maxLen = 1000) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .refine(isSafeHttpUrl, {
      message: "URL must be a valid http:// or https:// address",
    });

// --- Boards ---
export const listBoardsSchema = z.object({
  query: z.object({
    status: z.enum(BOARD_STATUS_VALUES).optional(),
    boardType: z.enum(BOARD_TYPE_VALUES).optional(),
    search: z.string().trim().max(120).optional(),
    ...paginationQueryFields,
  }),
});

export const createBoardSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(160),
    shortName: z.string().trim().max(40).optional().default(""),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(30)
      .regex(/^[A-Z0-9_-]+$/),
    country: z.string().trim().max(80).optional().default("India"),
    state: z.string().trim().max(80).nullable().optional().default(null),
    boardType: z.enum(BOARD_TYPE_VALUES).optional().default("STATE"),
    websiteUrl: safeHttpUrlSchema(500).optional().default(""),
    description: z.string().trim().max(600).optional().default(""),
  }),
});

export const updateBoardSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(160).optional(),
      shortName: z.string().trim().max(40).optional(),
      code: z
        .string()
        .trim()
        .toUpperCase()
        .min(2)
        .max(30)
        .regex(/^[A-Z0-9_-]+$/)
        .optional(),
      country: z.string().trim().max(80).optional(),
      state: z.string().trim().max(80).nullable().optional(),
      boardType: z.enum(BOARD_TYPE_VALUES).optional(),
      websiteUrl: safeHttpUrlSchema(500).optional(),
      description: z.string().trim().max(600).optional(),
      status: z.enum(BOARD_STATUS_VALUES).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});

// --- Grade Classes ---
export const createClassSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(60),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(1)
      .max(20)
      .regex(/^[A-Z0-9_-]+$/),
    level: z.coerce.number().int().min(1).max(20),
    description: z.string().trim().max(300).optional().default(""),
  }),
});

export const updateClassSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(2).max(60).optional(),
      level: z.coerce.number().int().min(1).max(20).optional(),
      description: z.string().trim().max(300).optional(),
      status: z.enum(BOARD_STATUS_VALUES).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});

// --- Academic Sessions ---
export const createSessionSchema = z.object({
  body: z.object({
    name: z.string().trim().min(4).max(40),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(4)
      .max(30)
      .regex(/^[A-Z0-9_-]+$/),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    status: z.enum(ACADEMIC_SESSION_STATUS_VALUES).optional().default("ACTIVE"),
    isDefault: z.boolean().optional().default(false),
    notes: z.string().trim().max(500).optional().default(""),
  }),
});

export const updateSessionSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      name: z.string().trim().min(4).max(40).optional(),
      startDate: z.coerce.date().optional(),
      endDate: z.coerce.date().optional(),
      status: z.enum(ACADEMIC_SESSION_STATUS_VALUES).optional(),
      isDefault: z.boolean().optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});

// --- Curriculum Versions ---
const sourceReferenceSchema = z.object({
  title: z.string().trim().min(2).max(200),
  url: safeHttpUrlSchema(1000).optional().default(""),
  issuingAuthority: z.string().trim().max(160).optional().default(""),
  sourceType: z
    .enum(["SYLLABUS", "NOTIFICATION", "CORRIGENDUM", "CLARIFICATION", "OTHER"])
    .optional()
    .default("SYLLABUS"),
  verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional().default("UNVERIFIED"),
  documentCode: z.string().trim().max(100).optional().default(""),
  documentAssetUrl: safeHttpUrlSchema(1000).optional().default(""),
  publishedDate: z.coerce.date().nullable().optional().default(null),
  effectiveDate: z.coerce.date().nullable().optional().default(null),
  retrievedAt: z.coerce.date().nullable().optional().default(null),
  notes: z.string().trim().max(500).optional().default(""),
});

export const listCurriculumVersionsSchema = z.object({
  query: z.object({
    boardId: objectIdSchema.optional(),
    classId: objectIdSchema.optional(),
    academicSessionId: objectIdSchema.optional(),
    status: z.enum(CURRICULUM_VERSION_STATUS_VALUES).optional(),
    includeArchived: booleanQuerySchema.optional(),
    ...paginationQueryFields,
  }),
});

export const curriculumVersionIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const createCurriculumVersionSchema = z.object({
  body: z.object({
    boardId: objectIdSchema,
    classId: objectIdSchema,
    academicSessionId: objectIdSchema,
    version: z.coerce.number().int().min(1).optional(),
    versionLabel: z.string().trim().min(2).max(160).optional(),
    effectiveFrom: z.coerce.date().nullable().optional(),
    effectiveTo: z.coerce.date().nullable().optional(),
    sourceReferences: z.array(sourceReferenceSchema).max(20).optional().default([]),
    changeSummary: z.string().trim().max(2000).optional().default(""),
    cloneFromVersionId: objectIdSchema.optional(),
    previousVersionId: objectIdSchema.optional(),
  }),
});

export const updateCurriculumVersionSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      versionLabel: z.string().trim().min(2).max(160).optional(),
      effectiveFrom: z.coerce.date().nullable().optional(),
      effectiveTo: z.coerce.date().nullable().optional(),
      sourceReferences: z.array(sourceReferenceSchema).max(20).optional(),
      changeSummary: z.string().trim().max(2000).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});

export const transitionVersionStatusSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    status: z.enum(CURRICULUM_VERSION_STATUS_VALUES),
    reviewNotes: z.string().trim().max(1000).optional().default(""),
  }),
});

export const compareVersionsSchema = z.object({
  query: z.object({
    baseVersionId: objectIdSchema,
    targetVersionId: objectIdSchema,
  }),
});

// --- Curriculum Subjects & Chapters ---
export const createCurriculumSubjectSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    subjectId: objectIdSchema.nullable().optional().default(null),
    name: z.string().trim().min(2).max(120),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(24)
      .regex(/^[A-Z0-9_-]+$/),
    slug: z.string().trim().lowercase().max(120).optional(),
    category: z.enum(SUBJECT_CATEGORY_VALUES).optional().default("COMPULSORY"),
    subjectGroup: z.string().trim().max(100).optional().default(""),
    order: z.coerce.number().int().min(0).optional().default(0),
    maxMarks: z.coerce.number().min(1).max(1000).nullable().optional().default(null),
    notes: z.string().trim().max(500).optional().default(""),
  }),
});

export const listCurriculumChaptersSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  query: z.object({
    curriculumSubjectId: objectIdSchema.optional(),
  }),
});

const topicInputSchema = z.union([
  z.string().trim().min(1).max(160),
  z.object({
    title: z.string().trim().min(1).max(160),
    slug: z.string().trim().lowercase().max(160).optional(),
    order: z.coerce.number().int().min(0).optional(),
    notes: z.string().trim().max(300).optional().default(""),
  }),
]);

export const createCurriculumChapterSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    curriculumSubjectId: objectIdSchema,
    legacyChapterId: objectIdSchema.nullable().optional().default(null),
    canonicalKey: z.string().trim().lowercase().max(160).optional(),
    title: z.string().trim().min(2).max(180),
    slug: z.string().trim().lowercase().max(180).optional(),
    chapterNumber: z.string().trim().max(30).optional().default(""),
    order: z.coerce.number().int().min(0).optional().default(0),
    term: z.string().trim().max(40).nullable().optional().default(null),
    marksWeightage: z.coerce.number().min(0).max(500).nullable().optional().default(null),
    topics: z.array(topicInputSchema).max(100).optional().default([]),
    notes: z.string().trim().max(600).optional().default(""),
  }),
});

export const updateCurriculumChapterSchema = z.object({
  params: z.object({ chapterId: objectIdSchema }),
  body: z
    .object({
      title: z.string().trim().min(2).max(180).optional(),
      chapterNumber: z.string().trim().max(30).optional(),
      order: z.coerce.number().int().min(0).optional(),
      term: z.string().trim().max(40).nullable().optional(),
      marksWeightage: z.coerce.number().min(0).max(500).nullable().optional(),
      topics: z.array(topicInputSchema).max(100).optional(),
      notes: z.string().trim().max(600).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});

// --- Question-Curriculum Mappings ---
export const mapQuestionCurriculumSchema = z.object({
  body: z.object({
    questionId: objectIdSchema,
    curriculumVersionId: objectIdSchema,
    curriculumSubjectId: objectIdSchema,
    curriculumChapterId: objectIdSchema,
    topicSlug: z.string().trim().lowercase().max(160).optional().default(""),
    mappingStatus: z.enum(MAPPING_STATUS_VALUES).optional().default("ACTIVE"),
    verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional().default("UNVERIFIED"),
    notes: z.string().trim().max(500).optional().default(""),
  }),
});

export const bulkMapQuestionCurriculumSchema = z.object({
  body: z.object({
    questionIds: z.array(objectIdSchema).min(1).max(200),
    curriculumVersionId: objectIdSchema,
    curriculumSubjectId: objectIdSchema,
    curriculumChapterId: objectIdSchema,
    topicSlug: z.string().trim().lowercase().max(160).optional().default(""),
    mappingStatus: z.enum(MAPPING_STATUS_VALUES).optional().default("ACTIVE"),
    verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional().default("UNVERIFIED"),
    notes: z.string().trim().max(500).optional().default(""),
  }),
});

export const listQuestionCurriculumMappingsSchema = z.object({
  query: z.object({
    questionId: objectIdSchema.optional(),
    curriculumVersionId: objectIdSchema.optional(),
    curriculumSubjectId: objectIdSchema.optional(),
    curriculumChapterId: objectIdSchema.optional(),
    mappingStatus: z.enum(MAPPING_STATUS_VALUES).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional(),
    ...paginationQueryFields,
  }),
});

export const updateQuestionCurriculumMappingSchema = z.object({
  params: z.object({ mappingId: objectIdSchema }),
  body: z
    .object({
      mappingStatus: z.enum(MAPPING_STATUS_VALUES).optional(),
      verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional(),
      notes: z.string().trim().max(500).optional(),
      verificationNote: z.string().trim().max(500).optional(),
      archiveReason: z.string().trim().max(300).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});

export const mappingIdParamSchema = z.object({
  params: z.object({ mappingId: objectIdSchema }),
});

// --- Question-Exam Mappings ---
export const mapQuestionExamSchema = z.object({
  body: z.object({
    questionId: objectIdSchema,
    examId: objectIdSchema,
    role: z.enum(QUESTION_EXAM_ROLE_VALUES),
    examYear: z.coerce.number().int().min(1950).max(2100).nullable().optional().default(null),
    examSession: z.string().trim().max(80).optional().default(""),
    paperCode: z.string().trim().max(60).optional().default(""),
    shift: z.string().trim().max(60).optional().default(""),
    questionNumberInPaper: z.coerce.number().int().min(1).nullable().optional().default(null),
    sourceReference: z.string().trim().max(300).optional().default(""),
    status: z.enum(MAPPING_STATUS_VALUES).optional().default("ACTIVE"),
    verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional().default("UNVERIFIED"),
    notes: z.string().trim().max(500).optional().default(""),
  }),
});

export const listQuestionExamMappingsSchema = z.object({
  query: z.object({
    questionId: objectIdSchema.optional(),
    examId: objectIdSchema.optional(),
    role: z.enum(QUESTION_EXAM_ROLE_VALUES).optional(),
    examYear: z.coerce.number().int().min(1950).max(2100).optional(),
    status: z.enum(MAPPING_STATUS_VALUES).optional(),
    verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional(),
    ...paginationQueryFields,
  }),
});

export const updateQuestionExamMappingSchema = z.object({
  params: z.object({ mappingId: objectIdSchema }),
  body: z
    .object({
      status: z.enum(MAPPING_STATUS_VALUES).optional(),
      verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional(),
      notes: z.string().trim().max(500).optional(),
      verificationNote: z.string().trim().max(500).optional(),
      archiveReason: z.string().trim().max(300).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, { message: "At least one field is required" }),
});
