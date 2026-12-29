import { Question } from "../models/question.model.js";
import { CurriculumVersion } from "../models/curriculum-version.model.js";
import { CurriculumSubject } from "../models/curriculum-subject.model.js";
import { CurriculumChapter } from "../models/curriculum-chapter.model.js";
import { Exam } from "../models/exam.model.js";
import { QuestionCurriculumMapping } from "../models/question-curriculum-mapping.model.js";
import { QuestionExamMapping } from "../models/question-exam-mapping.model.js";
import {
  MAPPING_STATUSES,
  VERIFICATION_STATUSES,
} from "../constants/curriculum.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { recordAuditLog } from "../utils/audit.js";

/**
 * Validates that curriculumVersionId, curriculumSubjectId, curriculumChapterId, and optional topicSlug
 * form a strictly consistent hierarchy before saving any mapping.
 */
const validateCurriculumHierarchy = async ({
  curriculumVersionId,
  curriculumSubjectId,
  curriculumChapterId,
  topicSlug = "",
}) => {
  const [version, subject, chapter] = await Promise.all([
    CurriculumVersion.findById(curriculumVersionId).select("_id status").lean(),
    CurriculumSubject.findById(curriculumSubjectId)
      .select("_id curriculumVersionId")
      .lean(),
    CurriculumChapter.findById(curriculumChapterId)
      .select("_id curriculumVersionId curriculumSubjectId topics")
      .lean(),
  ]);

  if (!version) throw ApiError.notFound("Curriculum version not found");
  if (!subject) throw ApiError.notFound("Curriculum subject not found");
  if (!chapter) throw ApiError.notFound("Curriculum chapter not found");

  if (subject.curriculumVersionId.toString() !== curriculumVersionId.toString()) {
    throw ApiError.badRequest(
      "Curriculum subject does not belong to the selected curriculum version"
    );
  }
  if (chapter.curriculumVersionId.toString() !== curriculumVersionId.toString()) {
    throw ApiError.badRequest(
      "Curriculum chapter does not belong to the selected curriculum version"
    );
  }
  if (chapter.curriculumSubjectId.toString() !== curriculumSubjectId.toString()) {
    throw ApiError.badRequest(
      "Curriculum chapter does not belong to the selected curriculum subject"
    );
  }

  const normalizedTopic = String(topicSlug || "").trim().toLowerCase();
  if (normalizedTopic && Array.isArray(chapter.topics) && chapter.topics.length > 0) {
    const validTopic = chapter.topics.some((t) => t.slug === normalizedTopic);
    if (!validTopic) {
      throw ApiError.badRequest(
        `Topic '${normalizedTopic}' does not belong to the selected curriculum chapter`
      );
    }
  }

  return { normalizedTopic };
};

// ---------------------------------------------------------------------------
// 1. QUESTION <-> CURRICULUM MAPPINGS
// ---------------------------------------------------------------------------
export const mapQuestionToCurriculum = async (payload, actorId, auditCtx = {}) => {
  const qExists = await Question.exists({ _id: payload.questionId });
  if (!qExists) throw ApiError.notFound("Canonical question not found");

  const { normalizedTopic } = await validateCurriculumHierarchy({
    curriculumVersionId: payload.curriculumVersionId,
    curriculumSubjectId: payload.curriculumSubjectId,
    curriculumChapterId: payload.curriculumChapterId,
    topicSlug: payload.topicSlug,
  });

  const existing = await QuestionCurriculumMapping.findOne({
    questionId: payload.questionId,
    curriculumVersionId: payload.curriculumVersionId,
    curriculumChapterId: payload.curriculumChapterId,
    topicSlug: normalizedTopic,
  }).lean();

  if (existing) {
    throw ApiError.conflict(
      "This question is already mapped to the selected curriculum version, chapter, and topic"
    );
  }

  const mapping = await QuestionCurriculumMapping.create({
    questionId: payload.questionId,
    curriculumVersionId: payload.curriculumVersionId,
    curriculumSubjectId: payload.curriculumSubjectId,
    curriculumChapterId: payload.curriculumChapterId,
    topicSlug: normalizedTopic,
    mappingStatus: payload.mappingStatus || MAPPING_STATUSES.ACTIVE,
    verificationStatus: payload.verificationStatus || VERIFICATION_STATUSES.UNVERIFIED,
    mappingSource: payload.mappingSource || "MANUAL",
    notes: payload.notes || "",
    createdBy: actorId || null,
    updatedBy: actorId || null,
  });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "QUESTION_CURRICULUM_MAPPED",
    resourceType: "QuestionCurriculumMapping",
    resourceId: mapping._id,
    after: {
      questionId: payload.questionId,
      curriculumVersionId: payload.curriculumVersionId,
      curriculumChapterId: payload.curriculumChapterId,
    },
  });

  return mapping.toObject();
};

export const bulkMapQuestionsToCurriculum = async (payload, actorId, auditCtx = {}) => {
  const {
    questionIds = [],
    curriculumVersionId,
    curriculumSubjectId,
    curriculumChapterId,
    topicSlug = "",
    mappingStatus = MAPPING_STATUSES.ACTIVE,
    verificationStatus = VERIFICATION_STATUSES.UNVERIFIED,
    notes = "",
  } = payload;

  const { normalizedTopic } = await validateCurriculumHierarchy({
    curriculumVersionId,
    curriculumSubjectId,
    curriculumChapterId,
    topicSlug,
  });

  const uniqueQIds = [...new Set(questionIds.map(String))];
  const existingQuestions = await Question.find({ _id: { $in: uniqueQIds } })
    .select("_id")
    .lean();
  const validQSet = new Set(existingQuestions.map((q) => q._id.toString()));

  const existingMappings = await QuestionCurriculumMapping.find({
    questionId: { $in: [...validQSet] },
    curriculumVersionId,
    curriculumChapterId,
    topicSlug: normalizedTopic,
  })
    .select("questionId")
    .lean();
  const alreadyMappedSet = new Set(existingMappings.map((m) => m.questionId.toString()));

  const toInsert = [];
  const skipped = [];
  const invalid = [];

  for (const qid of uniqueQIds) {
    if (!validQSet.has(qid)) {
      invalid.push(qid);
      continue;
    }
    if (alreadyMappedSet.has(qid)) {
      skipped.push(qid);
      continue;
    }
    toInsert.push({
      questionId: qid,
      curriculumVersionId,
      curriculumSubjectId,
      curriculumChapterId,
      topicSlug: normalizedTopic,
      mappingStatus,
      verificationStatus,
      mappingSource: "BULK_IMPORT",
      notes,
      createdBy: actorId || null,
      updatedBy: actorId || null,
    });
  }

  let createdCount = 0;
  if (toInsert.length > 0) {
    const inserted = await QuestionCurriculumMapping.insertMany(toInsert, { ordered: false });
    createdCount = inserted.length;
  }

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "QUESTION_CURRICULUM_BULK_MAPPED",
    resourceType: "QuestionCurriculumMapping",
    after: {
      curriculumVersionId,
      curriculumChapterId,
      createdCount,
      skippedCount: skipped.length,
      invalidCount: invalid.length,
    },
  });

  return {
    createdCount,
    skippedCount: skipped.length,
    invalidCount: invalid.length,
    invalidQuestionIds: invalid,
  };
};

export const listQuestionCurriculumMappings = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
  const filter = {};
  if (query.questionId) filter.questionId = query.questionId;
  if (query.curriculumVersionId) filter.curriculumVersionId = query.curriculumVersionId;
  if (query.curriculumSubjectId) filter.curriculumSubjectId = query.curriculumSubjectId;
  if (query.curriculumChapterId) filter.curriculumChapterId = query.curriculumChapterId;
  if (query.mappingStatus) filter.mappingStatus = query.mappingStatus;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;

  const [mappings, total] = await Promise.all([
    QuestionCurriculumMapping.find(filter)
      .populate({
        path: "curriculumVersionId",
        select: "version versionLabel status boardId classId academicSessionId",
        populate: [
          { path: "boardId", select: "name shortName code" },
          { path: "classId", select: "name code" },
          { path: "academicSessionId", select: "name code" },
        ],
      })
      .populate("curriculumSubjectId", "name code slug category")
      .populate("curriculumChapterId", "title slug chapterNumber order")
      .populate("questionId", "type difficulty language status content.text")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    QuestionCurriculumMapping.countDocuments(filter),
  ]);

  return { mappings, meta: buildPaginationMeta({ page, limit, total }) };
};

export const updateQuestionCurriculumMapping = async (
  mappingId,
  payload,
  actorId,
  auditCtx = {}
) => {
  const existing = await QuestionCurriculumMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question curriculum mapping not found");

  const updates = { ...payload, updatedBy: actorId || null };
  if (payload.verificationStatus === VERIFICATION_STATUSES.VERIFIED) {
    updates.verifiedBy = actorId || null;
    updates.verifiedAt = new Date();
  }

  const updated = await QuestionCurriculumMapping.findByIdAndUpdate(
    mappingId,
    { $set: updates },
    { returnDocument: "after", runValidators: true }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "QUESTION_CURRICULUM_MAPPING_UPDATED",
    resourceType: "QuestionCurriculumMapping",
    resourceId: updated._id,
    before: {
      mappingStatus: existing.mappingStatus,
      verificationStatus: existing.verificationStatus,
    },
    after: {
      mappingStatus: updated.mappingStatus,
      verificationStatus: updated.verificationStatus,
    },
  });

  return updated;
};

/**
 * Removing a mapping NEVER deletes the canonical Question.
 */
export const unmapQuestionFromCurriculum = async (mappingId, actorId, auditCtx = {}) => {
  const deleted = await QuestionCurriculumMapping.findByIdAndDelete(mappingId).lean();
  if (!deleted) throw ApiError.notFound("Question curriculum mapping not found");

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "QUESTION_CURRICULUM_UNMAPPED",
    resourceType: "QuestionCurriculumMapping",
    resourceId: deleted._id,
    before: {
      questionId: deleted.questionId,
      curriculumVersionId: deleted.curriculumVersionId,
      curriculumChapterId: deleted.curriculumChapterId,
    },
  });

  return { unmapped: true, questionId: deleted.questionId };
};

// ---------------------------------------------------------------------------
// 2. QUESTION <-> EXAM MAPPINGS (PAST PAPERS, COMPETITIVE TAGS, PRACTICE POOL)
// ---------------------------------------------------------------------------
export const mapQuestionToExam = async (payload, actorId, auditCtx = {}) => {
  const [qExists, examExists] = await Promise.all([
    Question.exists({ _id: payload.questionId }),
    Exam.exists({ _id: payload.examId }),
  ]);
  if (!qExists) throw ApiError.notFound("Canonical question not found");
  if (!examExists) throw ApiError.notFound("Exam not found");

  const normalized = {
    questionId: payload.questionId,
    examId: payload.examId,
    role: payload.role,
    examYear: payload.examYear ?? null,
    paperCode: String(payload.paperCode || "").trim(),
    shift: String(payload.shift || "").trim(),
  };

  const dup = await QuestionExamMapping.exists(normalized);
  if (dup) {
    throw ApiError.conflict("This question-exam mapping already exists");
  }

  const mapping = await QuestionExamMapping.create({
    ...normalized,
    examSession: payload.examSession || "",
    questionNumberInPaper: payload.questionNumberInPaper ?? null,
    sourceReference: payload.sourceReference || "",
    status: payload.status || MAPPING_STATUSES.ACTIVE,
    verificationStatus: payload.verificationStatus || VERIFICATION_STATUSES.UNVERIFIED,
    notes: payload.notes || "",
    createdBy: actorId || null,
  });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "QUESTION_EXAM_MAPPED",
    resourceType: "QuestionExamMapping",
    resourceId: mapping._id,
    after: {
      questionId: payload.questionId,
      examId: payload.examId,
      role: payload.role,
      examYear: payload.examYear ?? null,
    },
  });

  return mapping.toObject();
};

export const listQuestionExamMappings = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
  const filter = {};
  if (query.questionId) filter.questionId = query.questionId;
  if (query.examId) filter.examId = query.examId;
  if (query.role) filter.role = query.role;
  if (query.examYear) filter.examYear = Number(query.examYear);
  if (query.status) filter.status = query.status;

  const [mappings, total] = await Promise.all([
    QuestionExamMapping.find(filter)
      .populate("examId", "name code category examType")
      .populate("questionId", "type difficulty language status content.text")
      .sort({ examYear: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    QuestionExamMapping.countDocuments(filter),
  ]);

  return { mappings, meta: buildPaginationMeta({ page, limit, total }) };
};

export const unmapQuestionFromExam = async (mappingId, actorId, auditCtx = {}) => {
  const deleted = await QuestionExamMapping.findByIdAndDelete(mappingId).lean();
  if (!deleted) throw ApiError.notFound("Question exam mapping not found");

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "QUESTION_EXAM_UNMAPPED",
    resourceType: "QuestionExamMapping",
    resourceId: deleted._id,
    before: {
      questionId: deleted.questionId,
      examId: deleted.examId,
      role: deleted.role,
    },
  });

  return { unmapped: true, questionId: deleted.questionId };
};
