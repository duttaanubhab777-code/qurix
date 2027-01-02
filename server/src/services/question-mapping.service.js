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
import { PERMISSIONS, hasPermission } from "../constants/permissions.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { recordAuditLog } from "../utils/audit.js";

const handleDuplicateKeyError = (err, conflictMessage) => {
  if (err?.code === 11000) {
    throw ApiError.conflict(conflictMessage);
  }
  throw err;
};

const normalizeActor = (actorOrId) => {
  if (!actorOrId) return { id: null, role: null };
  if (typeof actorOrId === "string") return { id: actorOrId, role: null };
  return {
    id: actorOrId.id || actorOrId._id?.toString?.() || null,
    role: actorOrId.role || null,
  };
};

const canVerifyMappings = (actor) =>
  Boolean(actor?.role && hasPermission(actor.role, PERMISSIONS.QUESTION_MAP_VERIFY));

/**
 * Resolves verificationStatus safely on the server so clients can NEVER forge VERIFIED/REJECTED
 * without holding PERMISSIONS.QUESTION_MAP_VERIFY.
 */
const resolveInitialVerification = (requestedStatus, actor) => {
  const actorId = actor?.id || null;
  if (!requestedStatus || requestedStatus === VERIFICATION_STATUSES.UNVERIFIED) {
    return {
      verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
      verifiedBy: null,
      verifiedAt: null,
      rejectedBy: null,
      rejectedAt: null,
    };
  }

  if (!canVerifyMappings(actor)) {
    throw ApiError.forbidden(
      "You do not have permission to set mapping verification status. New mappings must start as UNVERIFIED."
    );
  }

  if (requestedStatus === VERIFICATION_STATUSES.VERIFIED) {
    return {
      verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      verifiedBy: actorId,
      verifiedAt: new Date(),
      rejectedBy: null,
      rejectedAt: null,
    };
  }

  if (requestedStatus === VERIFICATION_STATUSES.REJECTED) {
    return {
      verificationStatus: VERIFICATION_STATUSES.REJECTED,
      verifiedBy: null,
      verifiedAt: null,
      rejectedBy: actorId,
      rejectedAt: new Date(),
    };
  }

  throw ApiError.badRequest(`Invalid verificationStatus: ${requestedStatus}`);
};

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
export const mapQuestionToCurriculum = async (payload, actorOrId, auditCtx = {}) => {
  const actor = normalizeActor(actorOrId);
  const qExists = await Question.exists({ _id: payload.questionId });
  if (!qExists) throw ApiError.notFound("Canonical question not found");

  const { normalizedTopic } = await validateCurriculumHierarchy({
    curriculumVersionId: payload.curriculumVersionId,
    curriculumSubjectId: payload.curriculumSubjectId,
    curriculumChapterId: payload.curriculumChapterId,
    topicSlug: payload.topicSlug,
  });

  const verificationFields = resolveInitialVerification(payload.verificationStatus, actor);

  const existingActive = await QuestionCurriculumMapping.findOne({
    questionId: payload.questionId,
    curriculumVersionId: payload.curriculumVersionId,
    curriculumChapterId: payload.curriculumChapterId,
    topicSlug: normalizedTopic,
    mappingStatus: MAPPING_STATUSES.ACTIVE,
  }).lean();

  if (existingActive) {
    throw ApiError.conflict(
      "This question already has an active mapping to the selected curriculum version, chapter, and topic"
    );
  }

  let mapping;
  try {
    mapping = await QuestionCurriculumMapping.create({
      questionId: payload.questionId,
      curriculumVersionId: payload.curriculumVersionId,
      curriculumSubjectId: payload.curriculumSubjectId,
      curriculumChapterId: payload.curriculumChapterId,
      topicSlug: normalizedTopic,
      mappingStatus: MAPPING_STATUSES.ACTIVE,
      ...verificationFields,
      mappingSource: payload.mappingSource || "MANUAL",
      notes: payload.notes || "",
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  } catch (err) {
    handleDuplicateKeyError(
      err,
      "This question already has an active mapping to the selected curriculum version, chapter, and topic"
    );
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_CURRICULUM_MAPPED",
    resourceType: "QuestionCurriculumMapping",
    resourceId: mapping._id,
    after: {
      questionId: payload.questionId,
      curriculumVersionId: payload.curriculumVersionId,
      curriculumChapterId: payload.curriculumChapterId,
      verificationStatus: mapping.verificationStatus,
    },
  });

  return mapping.toObject();
};

export const bulkMapQuestionsToCurriculum = async (payload, actorOrId, auditCtx = {}) => {
  const actor = normalizeActor(actorOrId);
  const {
    questionIds = [],
    curriculumVersionId,
    curriculumSubjectId,
    curriculumChapterId,
    topicSlug = "",
    verificationStatus,
    notes = "",
  } = payload;

  const { normalizedTopic } = await validateCurriculumHierarchy({
    curriculumVersionId,
    curriculumSubjectId,
    curriculumChapterId,
    topicSlug,
  });

  const verificationFields = resolveInitialVerification(verificationStatus, actor);

  const uniqueQIds = [...new Set(questionIds.map(String))];
  const existingQuestions = await Question.find({ _id: { $in: uniqueQIds } })
    .select("_id")
    .lean();
  const validQSet = new Set(existingQuestions.map((q) => q._id.toString()));

  const existingActiveMappings = await QuestionCurriculumMapping.find({
    questionId: { $in: [...validQSet] },
    curriculumVersionId,
    curriculumChapterId,
    topicSlug: normalizedTopic,
    mappingStatus: MAPPING_STATUSES.ACTIVE,
  })
    .select("questionId")
    .lean();
  const alreadyMappedSet = new Set(existingActiveMappings.map((m) => m.questionId.toString()));

  const toInsert = [];
  const skipped = [];
  const invalid = [];
  const results = [];

  for (const qid of uniqueQIds) {
    if (!validQSet.has(qid)) {
      invalid.push(qid);
      results.push({ questionId: qid, status: "INVALID", reason: "Question not found" });
      continue;
    }
    if (alreadyMappedSet.has(qid)) {
      skipped.push(qid);
      results.push({
        questionId: qid,
        status: "SKIPPED",
        reason: "Already has an active mapping to this chapter/topic",
      });
      continue;
    }
    toInsert.push({
      questionId: qid,
      curriculumVersionId,
      curriculumSubjectId,
      curriculumChapterId,
      topicSlug: normalizedTopic,
      mappingStatus: MAPPING_STATUSES.ACTIVE,
      ...verificationFields,
      mappingSource: "BULK_IMPORT",
      notes,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    results.push({
      questionId: qid,
      status: "CREATED",
      verificationStatus: verificationFields.verificationStatus,
    });
  }

  let createdCount = 0;
  if (toInsert.length > 0) {
    const inserted = await QuestionCurriculumMapping.insertMany(toInsert, { ordered: false });
    createdCount = inserted.length;
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_CURRICULUM_BULK_MAPPED",
    resourceType: "QuestionCurriculumMapping",
    after: {
      curriculumVersionId,
      curriculumChapterId,
      createdCount,
      skippedCount: skipped.length,
      invalidCount: invalid.length,
      verificationStatus: verificationFields.verificationStatus,
    },
  });

  return {
    createdCount,
    skippedCount: skipped.length,
    invalidCount: invalid.length,
    invalidQuestionIds: invalid,
    results,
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
      .populate("verifiedBy", "fullName username role")
      .populate("archivedBy", "fullName username role")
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
  actorOrId,
  auditCtx = {}
) => {
  const actor = normalizeActor(actorOrId);
  const existing = await QuestionCurriculumMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question curriculum mapping not found");

  const updates = { updatedBy: actor.id };
  if (payload.notes !== undefined) updates.notes = payload.notes;
  if (payload.verificationNote !== undefined) updates.verificationNote = payload.verificationNote;

  if (payload.verificationStatus !== undefined) {
    if (!canVerifyMappings(actor)) {
      throw ApiError.forbidden("You do not have permission to verify or reject mappings");
    }
    if (
      existing.mappingStatus === MAPPING_STATUSES.ARCHIVED &&
      payload.mappingStatus !== MAPPING_STATUSES.ACTIVE
    ) {
      throw ApiError.badRequest(
        "Cannot change verification status of an archived mapping. Restore it first."
      );
    }
    updates.verificationStatus = payload.verificationStatus;
    if (payload.verificationStatus === VERIFICATION_STATUSES.VERIFIED) {
      updates.verifiedBy = actor.id;
      updates.verifiedAt = new Date();
      updates.rejectedBy = null;
      updates.rejectedAt = null;
    } else if (payload.verificationStatus === VERIFICATION_STATUSES.REJECTED) {
      updates.rejectedBy = actor.id;
      updates.rejectedAt = new Date();
      updates.verifiedBy = null;
      updates.verifiedAt = null;
    } else if (payload.verificationStatus === VERIFICATION_STATUSES.UNVERIFIED) {
      updates.verifiedBy = null;
      updates.verifiedAt = null;
      updates.rejectedBy = null;
      updates.rejectedAt = null;
    }
  }

  if (payload.mappingStatus !== undefined && payload.mappingStatus !== existing.mappingStatus) {
    if (payload.mappingStatus === MAPPING_STATUSES.ARCHIVED) {
      updates.mappingStatus = MAPPING_STATUSES.ARCHIVED;
      updates.archivedAt = new Date();
      updates.archivedBy = actor.id;
      updates.archiveReason = payload.archiveReason || payload.notes || "Archived by admin";
    } else if (payload.mappingStatus === MAPPING_STATUSES.ACTIVE) {
      const conflict = await QuestionCurriculumMapping.exists({
        _id: { $ne: existing._id },
        questionId: existing.questionId,
        curriculumVersionId: existing.curriculumVersionId,
        curriculumChapterId: existing.curriculumChapterId,
        topicSlug: existing.topicSlug || "",
        mappingStatus: MAPPING_STATUSES.ACTIVE,
      });
      if (conflict) {
        throw ApiError.conflict(
          "An active mapping already exists for this question, curriculum version, chapter, and topic"
        );
      }
      updates.mappingStatus = MAPPING_STATUSES.ACTIVE;
      updates.archivedAt = null;
      updates.archivedBy = null;
      updates.archiveReason = "";
    } else {
      updates.mappingStatus = payload.mappingStatus;
    }
  }

  let updated;
  try {
    updated = await QuestionCurriculumMapping.findByIdAndUpdate(
      mappingId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).lean();
  } catch (err) {
    handleDuplicateKeyError(
      err,
      "An active mapping already exists for this question, curriculum version, chapter, and topic"
    );
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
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
 * Unmapping archives the mapping to preserve historical audit/attempt integrity.
 * It NEVER deletes the canonical Question and NEVER affects other mappings.
 */
export const unmapQuestionFromCurriculum = async (
  mappingId,
  actorOrId,
  auditCtx = {},
  { reason = "" } = {}
) => {
  const actor = normalizeActor(actorOrId);
  const existing = await QuestionCurriculumMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question curriculum mapping not found");

  if (existing.mappingStatus === MAPPING_STATUSES.ARCHIVED) {
    return {
      archived: true,
      unmapped: true,
      alreadyArchived: true,
      mappingId: existing._id,
      questionId: existing.questionId,
    };
  }

  const archived = await QuestionCurriculumMapping.findByIdAndUpdate(
    mappingId,
    {
      $set: {
        mappingStatus: MAPPING_STATUSES.ARCHIVED,
        archivedAt: new Date(),
        archivedBy: actor.id,
        archiveReason: reason || "Unmapped by admin",
        updatedBy: actor.id,
      },
    },
    { returnDocument: "after" }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_CURRICULUM_ARCHIVED",
    resourceType: "QuestionCurriculumMapping",
    resourceId: archived._id,
    before: {
      mappingStatus: existing.mappingStatus,
      verificationStatus: existing.verificationStatus,
      questionId: existing.questionId,
      curriculumVersionId: existing.curriculumVersionId,
      curriculumChapterId: existing.curriculumChapterId,
    },
    after: {
      mappingStatus: archived.mappingStatus,
      archivedAt: archived.archivedAt,
      archiveReason: archived.archiveReason,
    },
  });

  return {
    archived: true,
    unmapped: true,
    mapping: archived,
    questionId: archived.questionId,
  };
};

export const restoreQuestionCurriculumMapping = async (mappingId, actorOrId, auditCtx = {}) => {
  const actor = normalizeActor(actorOrId);
  const existing = await QuestionCurriculumMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question curriculum mapping not found");

  if (existing.mappingStatus !== MAPPING_STATUSES.ARCHIVED) {
    throw ApiError.badRequest("Only archived mappings can be restored");
  }

  const conflict = await QuestionCurriculumMapping.exists({
    _id: { $ne: existing._id },
    questionId: existing.questionId,
    curriculumVersionId: existing.curriculumVersionId,
    curriculumChapterId: existing.curriculumChapterId,
    topicSlug: existing.topicSlug || "",
    mappingStatus: MAPPING_STATUSES.ACTIVE,
  });

  if (conflict) {
    throw ApiError.conflict(
      "Cannot restore: another active mapping already exists for this question, curriculum version, chapter, and topic"
    );
  }

  let restored;
  try {
    restored = await QuestionCurriculumMapping.findByIdAndUpdate(
      mappingId,
      {
        $set: {
          mappingStatus: MAPPING_STATUSES.ACTIVE,
          archivedAt: null,
          archivedBy: null,
          archiveReason: "",
          updatedBy: actor.id,
        },
      },
      { returnDocument: "after" }
    ).lean();
  } catch (err) {
    handleDuplicateKeyError(
      err,
      "Cannot restore: another active mapping already exists for this question, curriculum version, chapter, and topic"
    );
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_CURRICULUM_RESTORED",
    resourceType: "QuestionCurriculumMapping",
    resourceId: restored._id,
    before: { mappingStatus: MAPPING_STATUSES.ARCHIVED },
    after: {
      mappingStatus: restored.mappingStatus,
      verificationStatus: restored.verificationStatus,
    },
  });

  return restored;
};

// ---------------------------------------------------------------------------
// 2. QUESTION <-> EXAM MAPPINGS (PAST PAPERS, COMPETITIVE TAGS, PRACTICE POOL)
// ---------------------------------------------------------------------------
export const mapQuestionToExam = async (payload, actorOrId, auditCtx = {}) => {
  const actor = normalizeActor(actorOrId);
  const [qExists, examExists] = await Promise.all([
    Question.exists({ _id: payload.questionId }),
    Exam.exists({ _id: payload.examId }),
  ]);
  if (!qExists) throw ApiError.notFound("Canonical question not found");
  if (!examExists) throw ApiError.notFound("Exam not found");

  const verificationFields = resolveInitialVerification(payload.verificationStatus, actor);

  const normalized = {
    questionId: payload.questionId,
    examId: payload.examId,
    role: payload.role,
    examYear: payload.examYear ?? null,
    paperCode: String(payload.paperCode || "").trim(),
    shift: String(payload.shift || "").trim(),
  };

  const dup = await QuestionExamMapping.exists({
    ...normalized,
    status: MAPPING_STATUSES.ACTIVE,
  });
  if (dup) {
    throw ApiError.conflict("An active question-exam mapping already exists for these details");
  }

  let mapping;
  try {
    mapping = await QuestionExamMapping.create({
      ...normalized,
      examSession: payload.examSession || "",
      questionNumberInPaper: payload.questionNumberInPaper ?? null,
      marksInPaper: payload.marksInPaper ?? null,
      sourceReference: payload.sourceReference || "",
      mappingSource: payload.mappingSource || "MANUAL",
      status: MAPPING_STATUSES.ACTIVE,
      ...verificationFields,
      notes: payload.notes || "",
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  } catch (err) {
    handleDuplicateKeyError(
      err,
      "An active question-exam mapping already exists for these details"
    );
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_EXAM_MAPPED",
    resourceType: "QuestionExamMapping",
    resourceId: mapping._id,
    after: {
      questionId: payload.questionId,
      examId: payload.examId,
      role: payload.role,
      examYear: payload.examYear ?? null,
      verificationStatus: mapping.verificationStatus,
    },
  });

  return mapping.toObject();
};

export const updateQuestionExamMapping = async (mappingId, payload, actorOrId, auditCtx = {}) => {
  const actor = normalizeActor(actorOrId);
  const existing = await QuestionExamMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question exam mapping not found");

  const updates = { updatedBy: actor.id };
  if (payload.notes !== undefined) updates.notes = payload.notes;
  if (payload.verificationNote !== undefined) updates.verificationNote = payload.verificationNote;

  if (payload.verificationStatus !== undefined) {
    if (!canVerifyMappings(actor)) {
      throw ApiError.forbidden("You do not have permission to verify or reject exam mappings");
    }
    if (
      existing.status === MAPPING_STATUSES.ARCHIVED &&
      payload.status !== MAPPING_STATUSES.ACTIVE
    ) {
      throw ApiError.badRequest(
        "Cannot change verification status of an archived exam mapping. Restore it first."
      );
    }
    updates.verificationStatus = payload.verificationStatus;
    if (payload.verificationStatus === VERIFICATION_STATUSES.VERIFIED) {
      updates.verifiedBy = actor.id;
      updates.verifiedAt = new Date();
      updates.rejectedBy = null;
      updates.rejectedAt = null;
    } else if (payload.verificationStatus === VERIFICATION_STATUSES.REJECTED) {
      updates.rejectedBy = actor.id;
      updates.rejectedAt = new Date();
      updates.verifiedBy = null;
      updates.verifiedAt = null;
    } else {
      updates.verifiedBy = null;
      updates.verifiedAt = null;
      updates.rejectedBy = null;
      updates.rejectedAt = null;
    }
  }

  if (payload.status !== undefined && payload.status !== existing.status) {
    if (payload.status === MAPPING_STATUSES.ARCHIVED) {
      updates.status = MAPPING_STATUSES.ARCHIVED;
      updates.archivedAt = new Date();
      updates.archivedBy = actor.id;
      updates.archiveReason = payload.archiveReason || payload.notes || "Archived by admin";
    } else if (payload.status === MAPPING_STATUSES.ACTIVE) {
      const conflict = await QuestionExamMapping.exists({
        _id: { $ne: existing._id },
        questionId: existing.questionId,
        examId: existing.examId,
        role: existing.role,
        examYear: existing.examYear ?? null,
        paperCode: existing.paperCode || "",
        shift: existing.shift || "",
        status: MAPPING_STATUSES.ACTIVE,
      });
      if (conflict) {
        throw ApiError.conflict("An active exam mapping already exists for this occurrence");
      }
      updates.status = MAPPING_STATUSES.ACTIVE;
      updates.archivedAt = null;
      updates.archivedBy = null;
      updates.archiveReason = "";
    }
  }

  let updated;
  try {
    updated = await QuestionExamMapping.findByIdAndUpdate(
      mappingId,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).lean();
  } catch (err) {
    handleDuplicateKeyError(
      err,
      "An active exam mapping already exists for this occurrence"
    );
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_EXAM_MAPPING_UPDATED",
    resourceType: "QuestionExamMapping",
    resourceId: updated._id,
    before: { status: existing.status, verificationStatus: existing.verificationStatus },
    after: { status: updated.status, verificationStatus: updated.verificationStatus },
  });

  return updated;
};

export const listQuestionExamMappings = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
  const filter = {};
  if (query.questionId) filter.questionId = query.questionId;
  if (query.examId) filter.examId = query.examId;
  if (query.role) filter.role = query.role;
  if (query.examYear) filter.examYear = Number(query.examYear);
  if (query.status) filter.status = query.status;
  if (query.verificationStatus) filter.verificationStatus = query.verificationStatus;

  const [mappings, total] = await Promise.all([
    QuestionExamMapping.find(filter)
      .populate("examId", "name code category examType")
      .populate("questionId", "type difficulty language status content.text")
      .populate("verifiedBy", "fullName username role")
      .populate("archivedBy", "fullName username role")
      .sort({ examYear: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    QuestionExamMapping.countDocuments(filter),
  ]);

  return { mappings, meta: buildPaginationMeta({ page, limit, total }) };
};

export const unmapQuestionFromExam = async (
  mappingId,
  actorOrId,
  auditCtx = {},
  { reason = "" } = {}
) => {
  const actor = normalizeActor(actorOrId);
  const existing = await QuestionExamMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question exam mapping not found");

  if (existing.status === MAPPING_STATUSES.ARCHIVED) {
    return {
      archived: true,
      unmapped: true,
      alreadyArchived: true,
      mappingId: existing._id,
      questionId: existing.questionId,
    };
  }

  const archived = await QuestionExamMapping.findByIdAndUpdate(
    mappingId,
    {
      $set: {
        status: MAPPING_STATUSES.ARCHIVED,
        archivedAt: new Date(),
        archivedBy: actor.id,
        archiveReason: reason || "Unmapped by admin",
        updatedBy: actor.id,
      },
    },
    { returnDocument: "after" }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_EXAM_ARCHIVED",
    resourceType: "QuestionExamMapping",
    resourceId: archived._id,
    before: {
      questionId: existing.questionId,
      examId: existing.examId,
      role: existing.role,
      status: existing.status,
    },
    after: {
      status: archived.status,
      archivedAt: archived.archivedAt,
    },
  });

  return {
    archived: true,
    unmapped: true,
    mapping: archived,
    questionId: archived.questionId,
  };
};

export const restoreQuestionExamMapping = async (mappingId, actorOrId, auditCtx = {}) => {
  const actor = normalizeActor(actorOrId);
  const existing = await QuestionExamMapping.findById(mappingId).lean();
  if (!existing) throw ApiError.notFound("Question exam mapping not found");

  if (existing.status !== MAPPING_STATUSES.ARCHIVED) {
    throw ApiError.badRequest("Only archived exam mappings can be restored");
  }

  const conflict = await QuestionExamMapping.exists({
    _id: { $ne: existing._id },
    questionId: existing.questionId,
    examId: existing.examId,
    role: existing.role,
    examYear: existing.examYear ?? null,
    paperCode: existing.paperCode || "",
    shift: existing.shift || "",
    status: MAPPING_STATUSES.ACTIVE,
  });

  if (conflict) {
    throw ApiError.conflict("Cannot restore: another active exam mapping already exists");
  }

  let restored;
  try {
    restored = await QuestionExamMapping.findByIdAndUpdate(
      mappingId,
      {
        $set: {
          status: MAPPING_STATUSES.ACTIVE,
          archivedAt: null,
          archivedBy: null,
          archiveReason: "",
          updatedBy: actor.id,
        },
      },
      { returnDocument: "after" }
    ).lean();
  } catch (err) {
    handleDuplicateKeyError(
      err,
      "Cannot restore: another active exam mapping already exists"
    );
  }

  await recordAuditLog({
    ...auditCtx,
    actorId: actor.id,
    action: "QUESTION_EXAM_RESTORED",
    resourceType: "QuestionExamMapping",
    resourceId: restored._id,
    before: { status: MAPPING_STATUSES.ARCHIVED },
    after: { status: restored.status, verificationStatus: restored.verificationStatus },
  });

  return restored;
};
