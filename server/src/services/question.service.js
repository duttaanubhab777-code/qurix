import {
  Question,
  AcademicQuestion,
  NonAcademicQuestion,
} from "../models/question.model.js";
import { Subject } from "../models/subject.model.js";
import { Chapter } from "../models/chapter.model.js";
import { Exam } from "../models/exam.model.js";
import { Passage } from "../models/passage.model.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
} from "../constants/question.constants.js";
import { ROLES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  computeQuestionContentHash,
  normalizeNumericConfig,
  validateQuestionLogic,
} from "../utils/question-rules.js";
import {
  extractAssetPublicIds,
  cleanupReplacedAssets,
  destroyAssetsByPublicIds,
} from "./cloudinary.service.js";
import { syncPassageQuestionCount } from "./passage.service.js";

const isAdminRole = (role) => role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;

const REVIEW_ACTION_CONFIG = {
  SUBMIT: {
    targetStatus: QUESTION_STATUSES.PENDING_REVIEW,
    allowedFrom: [QUESTION_STATUSES.DRAFT, QUESTION_STATUSES.REJECTED],
    auditAction: "QUESTION_SUBMITTED_FOR_REVIEW",
    setsReviewer: false,
  },
  APPROVE: {
    targetStatus: QUESTION_STATUSES.APPROVED,
    allowedFrom: [
      QUESTION_STATUSES.DRAFT,
      QUESTION_STATUSES.PENDING_REVIEW,
      QUESTION_STATUSES.ARCHIVED,
    ],
    auditAction: "QUESTION_APPROVED",
    setsReviewer: true,
  },
  REJECT: {
    targetStatus: QUESTION_STATUSES.REJECTED,
    allowedFrom: [QUESTION_STATUSES.PENDING_REVIEW, QUESTION_STATUSES.DRAFT],
    auditAction: "QUESTION_REJECTED",
    setsReviewer: true,
  },
  ARCHIVE: {
    targetStatus: QUESTION_STATUSES.ARCHIVED,
    allowedFrom: [
      QUESTION_STATUSES.DRAFT,
      QUESTION_STATUSES.PENDING_REVIEW,
      QUESTION_STATUSES.APPROVED,
      QUESTION_STATUSES.REJECTED,
    ],
    auditAction: "QUESTION_ARCHIVED",
    setsReviewer: false,
  },
  RESTORE_DRAFT: {
    targetStatus: QUESTION_STATUSES.DRAFT,
    allowedFrom: [QUESTION_STATUSES.REJECTED, QUESTION_STATUSES.ARCHIVED],
    auditAction: "QUESTION_RESTORED_DRAFT",
    setsReviewer: false,
  },
};

const validateAcademicReferences = async ({
  subjectId,
  chapterId,
  examIds = [],
  boardIds = [],
}) => {
  const [subjectExists, chapter] = await Promise.all([
    Subject.exists({ _id: subjectId }),
    Chapter.findById(chapterId).select("subjectId").lean(),
  ]);

  if (!subjectExists) {
    throw ApiError.notFound("Referenced subject not found");
  }
  if (!chapter) {
    throw ApiError.notFound("Referenced chapter not found");
  }
  if (chapter.subjectId.toString() !== subjectId.toString()) {
    throw ApiError.badRequest("Chapter does not belong to the specified subject");
  }

  const allExamIds = [...new Set([...examIds, ...boardIds].map(String))];
  if (allExamIds.length > 0) {
    const foundCount = await Exam.countDocuments({ _id: { $in: allExamIds } });
    if (foundCount !== allExamIds.length) {
      throw ApiError.notFound("One or more referenced examIds/boardIds were not found");
    }
  }
};

const validatePassageReference = async (passageId) => {
  if (!passageId) return;
  const exists = await Passage.exists({ _id: passageId });
  if (!exists) {
    throw ApiError.notFound("Referenced passage not found");
  }
};

export const checkDuplicateQuestion = async (payload) => {
  const contentHash = computeQuestionContentHash(payload);
  const existing = await Question.findOne({
    contentHash,
    domain: payload.domain,
    language: payload.language,
  })
    .select("_id domain type language status content.text createdAt")
    .lean();

  return {
    isDuplicate: Boolean(existing),
    contentHash,
    existingQuestion: existing || null,
  };
};

export const listQuestions = async (query = {}, { isPrivileged = false } = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  // স্টুডেন্ট / পাবলিক রিকোয়েস্টে শুধু APPROVED প্রশ্নই দেখাবে
  if (!isPrivileged) {
    filter.status = QUESTION_STATUSES.APPROVED;
  } else if (query.status) {
    filter.status = query.status;
  }

  if (query.domain) filter.domain = query.domain;
  if (query.type) filter.type = query.type;
  if (query.difficulty) filter.difficulty = query.difficulty;
  if (query.nature) filter.nature = query.nature;
  if (query.language) filter.language = query.language;
  if (query.translationGroupId) filter.translationGroupId = query.translationGroupId;
  if (query.passageId) filter.passageId = query.passageId;
  if (query.subjectId) filter.subjectId = query.subjectId;
  if (query.chapterId) filter.chapterId = query.chapterId;
  if (query.topicSlug) filter.topicSlug = query.topicSlug;
  if (query.examId) filter["academic.examIds"] = query.examId;
  if (query.boardId) filter["academic.boardIds"] = query.boardId;
  if (query.classLevel) filter["academic.classLevels"] = query.classLevel;
  if (query.term) filter["academic.term"] = query.term;
  if (query.categorySlug) filter.categorySlug = query.categorySlug;
  if (query.tag) filter.tags = query.tag;

  // PYQ ফিল্টারিং
  if (typeof query.isPyq === "boolean") {
    filter["source.isPyq"] = query.isPyq;
  }
  if (query.examCode) {
    filter["source.examCode"] = query.examCode;
  }
  if (query.pyqYear) {
    filter["source.year"] = query.pyqYear;
  } else if (query.minYear || query.maxYear) {
    filter["source.year"] = {};
    if (query.minYear) filter["source.year"].$gte = query.minYear;
    if (query.maxYear) filter["source.year"].$lte = query.maxYear;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ "content.text": regex }, { tags: regex }];
  }

  let dbQuery = Question.find(filter)
    .populate("subjectId", "name slug code")
    .populate("chapterId", "title slug term")
    .populate("passageId", "title language difficulty")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // শুধু Admin/Reviewer চাইলে answer ও solution সিলেক্ট করতে পারবে
  if (isPrivileged && query.includeAnswer === true) {
    dbQuery = dbQuery.select("+answer +solution");
  }

  const [items, total] = await Promise.all([
    dbQuery.lean(),
    Question.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getQuestionById = async (
  id,
  { isPrivileged = false, includeAnswer = false } = {}
) => {
  let dbQuery = Question.findById(id)
    .populate("subjectId", "name slug code")
    .populate("chapterId", "title slug term")
    .populate("passageId", "title language difficulty content")
    .populate("academic.examIds", "name code category")
    .populate("academic.boardIds", "name code category");

  if (isPrivileged && includeAnswer) {
    dbQuery = dbQuery.select("+answer +solution");
  }

  const question = await dbQuery.lean();
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  if (!isPrivileged && question.status !== QUESTION_STATUSES.APPROVED) {
    throw ApiError.notFound("Question not found");
  }

  // একই translationGroupId-তে অন্য ভাষার ভার্সন (EN/BN) থাকলে সেগুলোও দেখানো হবে
  let translations = [];
  if (question.translationGroupId) {
    const transFilter = {
      translationGroupId: question.translationGroupId,
      _id: { $ne: question._id },
    };
    if (!isPrivileged) {
      transFilter.status = QUESTION_STATUSES.APPROVED;
    }
    translations = await Question.find(transFilter)
      .select("_id language status")
      .lean();
  }

  return { ...question, translations };
};

export const createQuestion = async (payload, auditCtx = {}, actorRole = ROLES.REVIEWER) => {
  const normalizedNumericConfig = normalizeNumericConfig(
    payload.type,
    payload.numericConfig
  );

  validateQuestionLogic({
    type: payload.type,
    options: payload.options,
    numericConfig: normalizedNumericConfig,
    answer: payload.answer,
    solution: payload.solution,
  });

  if (payload.domain === QUESTION_DOMAINS.ACADEMIC) {
    await validateAcademicReferences({
      subjectId: payload.subjectId,
      chapterId: payload.chapterId,
      examIds: payload.academic?.examIds || [],
      boardIds: payload.academic?.boardIds || [],
    });
  }

  await validatePassageReference(payload.passageId);

  const contentHash = computeQuestionContentHash({
    domain: payload.domain,
    type: payload.type,
    language: payload.language,
    content: payload.content,
    options: payload.options,
  });

  if (!payload.allowDuplicate) {
    const duplicate = await Question.findOne({
      contentHash,
      domain: payload.domain,
      language: payload.language,
    })
      .select("_id status")
      .lean();

    if (duplicate) {
      throw ApiError.conflict(
        "A duplicate question with identical content already exists",
        [{ field: "contentHash", existingQuestionId: duplicate._id.toString() }]
      );
    }
  }

  // শুধু ADMIN / SUPER_ADMIN সরাসরি APPROVED স্ট্যাটাসে প্রশ্ন বানাতে পারবে
  let resolvedStatus = QUESTION_STATUSES.DRAFT;
  if (payload.status) {
    if (payload.status === QUESTION_STATUSES.APPROVED && !isAdminRole(actorRole)) {
      resolvedStatus = QUESTION_STATUSES.PENDING_REVIEW;
    } else {
      resolvedStatus = payload.status;
    }
  }

  const tags = [...new Set((payload.tags || []).map((t) => t.trim()).filter(Boolean))];
  const baseData = {
    type: payload.type,
    difficulty: payload.difficulty,
    nature: payload.nature ?? null,
    language: payload.language,
    translationGroupId: payload.translationGroupId ?? null,
    passageId: payload.passageId ?? null,
    passageOrder: payload.passageId ? (payload.passageOrder ?? null) : null,
    topicSlug: payload.topicSlug ?? null,
    tags,
    estimatedTimeSec: payload.estimatedTimeSec,
    content: payload.content,
    options: payload.options || [],
    numericConfig: normalizedNumericConfig,
    answer: payload.answer || {},
    ...(payload.marks && { marks: payload.marks }),
    solution: payload.solution || { hint: "", content: { text: "", assets: [] } },
    status: resolvedStatus,
    contentHash,
    createdBy: auditCtx.actorId,
    ...(resolvedStatus === QUESTION_STATUSES.APPROVED && {
      reviewedBy: auditCtx.actorId,
      reviewedAt: new Date(),
    }),
  };

  let created;
  if (payload.domain === QUESTION_DOMAINS.ACADEMIC) {
    created = await AcademicQuestion.create({
      ...baseData,
      subjectId: payload.subjectId,
      chapterId: payload.chapterId,
      academic: {
        classLevels: [...new Set(payload.academic?.classLevels || [])],
        boardIds: payload.academic?.boardIds || [],
        examIds: payload.academic?.examIds || [],
        term: payload.academic?.term ?? null,
      },
      source: payload.source || { isPyq: false },
    });
  } else {
    created = await NonAcademicQuestion.create({
      ...baseData,
      categorySlug: payload.categorySlug,
      metadata: payload.metadata || {},
    });
  }

  if (created.passageId && created.status === QUESTION_STATUSES.APPROVED) {
    await syncPassageQuestionCount(created.passageId);
  }

  await recordAuditLog({
    ...auditCtx,
    action: "QUESTION_CREATED",
    resourceType: "Question",
    resourceId: created._id,
    metadata: {
      domain: created.domain,
      type: created.type,
      language: created.language,
      status: created.status,
    },
  });

  return created.toObject();
};

export const updateQuestion = async (id, payload, auditCtx = {}) => {
  const question = await Question.findById(id).select("+answer +solution");
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  const nextType = payload.type ?? question.type;
  const nextLanguage = payload.language ?? question.language;
  const nextContent = payload.content ?? question.content;
  const nextOptions = payload.options !== undefined ? payload.options : question.options;
  const nextNumericConfig = normalizeNumericConfig(
    nextType,
    payload.numericConfig
      ? { ...(question.numericConfig?.toObject?.() || question.numericConfig), ...payload.numericConfig }
      : question.numericConfig
  );
  const nextAnswer = payload.answer
    ? { ...(question.answer?.toObject?.() || question.answer || {}), ...payload.answer }
    : question.answer;
  const nextSolution = payload.solution
    ? { ...(question.solution?.toObject?.() || question.solution || {}), ...payload.solution }
    : question.solution;

  validateQuestionLogic({
    type: nextType,
    options: nextOptions,
    numericConfig: nextNumericConfig,
    answer: nextAnswer,
    solution: nextSolution,
  });

  if (question.domain === QUESTION_DOMAINS.ACADEMIC) {
    const nextSubjectId = payload.subjectId ?? question.subjectId;
    const nextChapterId = payload.chapterId ?? question.chapterId;
    const nextExamIds = payload.academic?.examIds ?? question.academic?.examIds ?? [];
    const nextBoardIds = payload.academic?.boardIds ?? question.academic?.boardIds ?? [];

    if (payload.subjectId || payload.chapterId || payload.academic?.examIds || payload.academic?.boardIds) {
      await validateAcademicReferences({
        subjectId: nextSubjectId,
        chapterId: nextChapterId,
        examIds: nextExamIds,
        boardIds: nextBoardIds,
      });
    }
  }

  const oldPassageId = question.passageId ? question.passageId.toString() : null;
  const nextPassageId =
    payload.passageId !== undefined ? payload.passageId : question.passageId;

  if (payload.passageId) {
    await validatePassageReference(payload.passageId);
  }

  const nextContentHash = computeQuestionContentHash({
    domain: question.domain,
    type: nextType,
    language: nextLanguage,
    content: nextContent,
    options: nextOptions,
  });

  if (!payload.allowDuplicate && nextContentHash !== question.contentHash) {
    const duplicate = await Question.findOne({
      _id: { $ne: id },
      contentHash: nextContentHash,
      domain: question.domain,
      language: nextLanguage,
    })
      .select("_id")
      .lean();

    if (duplicate) {
      throw ApiError.conflict(
        "Updated question matches an existing duplicate question",
        [{ field: "contentHash", existingQuestionId: duplicate._id.toString() }]
      );
    }
  }

  const previousPublicIds = extractAssetPublicIds(question);
  const changedFields = Object.keys(payload).filter((k) => k !== "allowDuplicate");

  // সাধারণ ফিল্ড আপডেট
  const directFields = [
    "type",
    "difficulty",
    "nature",
    "language",
    "translationGroupId",
    "passageId",
    "passageOrder",
    "topicSlug",
    "estimatedTimeSec",
    "content",
    "options",
    "marks",
  ];
  for (const field of directFields) {
    if (payload[field] !== undefined) {
      question[field] = payload[field];
    }
  }

  if (payload.tags !== undefined) {
    question.tags = [...new Set(payload.tags.map((t) => t.trim()).filter(Boolean))];
  }
  if (!question.passageId) {
    question.passageOrder = null;
  }

  question.numericConfig = nextNumericConfig;
  question.answer = nextAnswer;
  question.solution = nextSolution;
  question.contentHash = nextContentHash;

  if (question.domain === QUESTION_DOMAINS.ACADEMIC) {
    if (payload.subjectId) question.subjectId = payload.subjectId;
    if (payload.chapterId) question.chapterId = payload.chapterId;
    if (payload.academic) {
      question.academic = {
        ...(question.academic?.toObject?.() || question.academic || {}),
        ...payload.academic,
      };
    }
    if (payload.source) {
      question.source = {
        ...(question.source?.toObject?.() || question.source || {}),
        ...payload.source,
      };
    }
  } else {
    if (payload.categorySlug) question.categorySlug = payload.categorySlug;
    if (payload.metadata) question.metadata = payload.metadata;
  }

  // Approved প্রশ্নের মূল কন্টেন্ট/অপশন/উত্তর বদলালে version ১ বাড়বে
  if (
    question.status === QUESTION_STATUSES.APPROVED &&
    (payload.content || payload.options || payload.answer || payload.solution)
  ) {
    question.version = (question.version || 1) + 1;
  }

  await question.save();

  // Zero-Waste Cloudinary cleanup: যে ছবিগুলো রিপ্লেস বা বাদ দেওয়া হয়েছে সেগুলো মুছে ফেলবে
  const nextPublicIds = extractAssetPublicIds(question);
  await cleanupReplacedAssets(previousPublicIds, nextPublicIds);

  // প্যাসেজ বদলালে পুরোনো ও নতুন দুটো প্যাসেজেরই questionCount সিঙ্ক হবে
  const newPassageIdStr = nextPassageId ? nextPassageId.toString() : null;
  if (oldPassageId !== newPassageIdStr) {
    if (oldPassageId) await syncPassageQuestionCount(oldPassageId);
    if (newPassageIdStr) await syncPassageQuestionCount(newPassageIdStr);
  }

  await recordAuditLog({
    ...auditCtx,
    action: "QUESTION_UPDATED",
    resourceType: "Question",
    resourceId: question._id,
    metadata: { changedFields, version: question.version },
  });

  return question.toObject();
};

export const reviewQuestion = async (
  id,
  { action, reviewNotes = "" },
  auditCtx = {}
) => {
  const config = REVIEW_ACTION_CONFIG[action];
  if (!config) {
    throw ApiError.badRequest(`Unsupported review action: ${action}`);
  }

  const question = await Question.findById(id);
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  if (!config.allowedFrom.includes(question.status)) {
    throw ApiError.badRequest(
      `Cannot perform "${action}" on a question with status "${question.status}"`
    );
  }

  const previousStatus = question.status;
  question.status = config.targetStatus;
  if (reviewNotes) {
    question.reviewNotes = reviewNotes;
  }
  if (config.setsReviewer) {
    question.reviewedBy = auditCtx.actorId;
    question.reviewedAt = new Date();
  }

  await question.save();

  if (
    question.passageId &&
    (previousStatus === QUESTION_STATUSES.APPROVED ||
      question.status === QUESTION_STATUSES.APPROVED)
  ) {
    await syncPassageQuestionCount(question.passageId);
  }

  await recordAuditLog({
    ...auditCtx,
    action: config.auditAction,
    resourceType: "Question",
    resourceId: question._id,
    metadata: {
      previousStatus,
      newStatus: question.status,
      reviewNotes: question.reviewNotes,
    },
  });

  return question.toObject();
};

export const bulkReviewQuestions = async (
  { questionIds, action, reviewNotes = "" },
  auditCtx = {}
) => {
  const config = REVIEW_ACTION_CONFIG[action];
  if (!config) {
    throw ApiError.badRequest(`Unsupported bulk review action: ${action}`);
  }

  const questions = await Question.find({
    _id: { $in: questionIds },
    status: { $in: config.allowedFrom },
  })
    .select("_id passageId status")
    .lean();

  if (questions.length === 0) {
    throw ApiError.badRequest(
      `No eligible questions found to perform "${action}"`
    );
  }

  const eligibleIds = questions.map((q) => q._id);
  const updateDoc = {
    status: config.targetStatus,
    ...(reviewNotes && { reviewNotes }),
    ...(config.setsReviewer && {
      reviewedBy: auditCtx.actorId,
      reviewedAt: new Date(),
    }),
  };

  await Question.updateMany({ _id: { $in: eligibleIds } }, { $set: updateDoc });

  const affectedPassageIds = [
    ...new Set(questions.map((q) => q.passageId?.toString()).filter(Boolean)),
  ];
  await Promise.all(affectedPassageIds.map((pid) => syncPassageQuestionCount(pid)));

  await recordAuditLog({
    ...auditCtx,
    action: "QUESTIONS_BULK_REVIEWED",
    resourceType: "Question",
    resourceId: null,
    metadata: {
      action,
      targetStatus: config.targetStatus,
      requestedCount: questionIds.length,
      updatedCount: eligibleIds.length,
    },
  });

  return {
    updatedCount: eligibleIds.length,
    skippedCount: questionIds.length - eligibleIds.length,
    status: config.targetStatus,
  };
};

export const deleteQuestion = async (id, auditCtx = {}) => {
  const question = await Question.findById(id).select("+answer +solution").lean();
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  const publicIds = extractAssetPublicIds(question);
  await Question.deleteOne({ _id: id });
  await destroyAssetsByPublicIds(publicIds);

  if (question.passageId) {
    await syncPassageQuestionCount(question.passageId);
  }

  await recordAuditLog({
    ...auditCtx,
    action: "QUESTION_DELETED",
    resourceType: "Question",
    resourceId: id,
    metadata: {
      domain: question.domain,
      type: question.type,
      destroyedAssets: publicIds.length,
    },
  });

  return { id };
};
