import { Passage } from "../models/passage.model.js";
import { Question } from "../models/question.model.js";
import { Subject } from "../models/subject.model.js";
import { Chapter } from "../models/chapter.model.js";
import { QUESTION_STATUSES } from "../constants/question.constants.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  extractAssetPublicIds,
  cleanupReplacedAssets,
  destroyAssetsByPublicIds,
  filterUnreferencedPublicIds,
} from "./cloudinary.service.js";

/**
 * প্যাসেজের আন্ডারে মোট Approved প্রশ্নের সংখ্যা সিঙ্ক রাখে,
 * যাতে টেস্ট ইঞ্জিন কখনো খালি প্যাসেজ না তোলে।
 */
export const syncPassageQuestionCount = async (passageId) => {
  if (!passageId) return 0;

  const approvedCount = await Question.countDocuments({
    passageId,
    status: QUESTION_STATUSES.APPROVED,
  });

  await Passage.updateOne(
    { _id: passageId },
    { $set: { questionCount: approvedCount } }
  );

  return approvedCount;
};

const validatePassageReferences = async ({ subjectId, chapterId }) => {
  if (subjectId) {
    const subjectExists = await Subject.exists({ _id: subjectId });
    if (!subjectExists) {
      throw ApiError.notFound("Referenced subject not found");
    }
  }

  if (chapterId) {
    const chapter = await Chapter.findById(chapterId).select("subjectId").lean();
    if (!chapter) {
      throw ApiError.notFound("Referenced chapter not found");
    }
    if (subjectId && chapter.subjectId.toString() !== subjectId.toString()) {
      throw ApiError.badRequest("Chapter does not belong to the specified subject");
    }
  }
};

export const listPassages = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.subjectId) filter.subjectId = query.subjectId;
  if (query.chapterId) filter.chapterId = query.chapterId;
  if (query.difficulty) filter.difficulty = query.difficulty;
  if (query.language) filter.language = query.language;
  if (query.translationGroupId) filter.translationGroupId = query.translationGroupId;
  if (query.tag) filter.tags = query.tag;
  if (query.hasQuestions === true) filter.questionCount = { $gt: 0 };
  if (query.hasQuestions === false) filter.questionCount = 0;

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { title: regex },
      { "content.text": regex },
      { tags: regex },
    ];
  }

  const [items, total] = await Promise.all([
    Passage.find(filter)
      .populate("subjectId", "name slug code")
      .populate("chapterId", "title slug")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Passage.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getPassageById = async (
  id,
  { includeQuestions = false, includeAnswer = false, isPrivileged = false } = {}
) => {
  const passage = await Passage.findById(id)
    .populate("subjectId", "name slug code")
    .populate("chapterId", "title slug")
    .lean();

  if (!passage) {
    throw ApiError.notFound("Passage not found");
  }

  const result = { ...passage };

  if (includeQuestions) {
    const questionFilter = { passageId: id };
    if (!isPrivileged) {
      questionFilter.status = QUESTION_STATUSES.APPROVED;
    }

    let qQuery = Question.find(questionFilter).sort({ passageOrder: 1, createdAt: 1 });
    if (isPrivileged && includeAnswer) {
      qQuery = qQuery.select("+answer +solution");
    }

    result.questions = await qQuery.lean();
  }

  return result;
};

export const createPassage = async (payload, auditCtx = {}) => {
  await validatePassageReferences({
    subjectId: payload.subjectId,
    chapterId: payload.chapterId,
  });

  const tags = [...new Set((payload.tags || []).map((t) => t.trim()).filter(Boolean))];

  const passage = await Passage.create({
    title: payload.title ?? "",
    difficulty: payload.difficulty,
    language: payload.language,
    translationGroupId: payload.translationGroupId ?? null,
    subjectId: payload.subjectId ?? null,
    chapterId: payload.chapterId ?? null,
    tags,
    questionCount: 0,
    content: payload.content,
    createdBy: auditCtx.actorId,
  });

  await recordAuditLog({
    ...auditCtx,
    action: "PASSAGE_CREATED",
    resourceType: "Passage",
    resourceId: passage._id,
    metadata: {
      title: passage.title,
      language: passage.language,
      difficulty: passage.difficulty,
    },
  });

  return passage.toObject();
};

export const updatePassage = async (id, payload, auditCtx = {}) => {
  const passage = await Passage.findById(id);
  if (!passage) {
    throw ApiError.notFound("Passage not found");
  }

  if (
    normalizeRole(auditCtx.actorRole) === ROLES.TEACHER &&
    (!passage.createdBy || passage.createdBy.toString() !== String(auditCtx.actorId || ""))
  ) {
    throw ApiError.forbidden("Teachers can only edit their own passages");
  }

  const nextSubjectId =
    payload.subjectId !== undefined ? payload.subjectId : passage.subjectId;
  const nextChapterId =
    payload.chapterId !== undefined ? payload.chapterId : passage.chapterId;

  await validatePassageReferences({
    subjectId: nextSubjectId,
    chapterId: nextChapterId,
  });

  const previousPublicIds = extractAssetPublicIds(passage);

  const updates = { ...payload };
  if (updates.tags) {
    updates.tags = [...new Set(updates.tags.map((t) => t.trim()).filter(Boolean))];
  }

  const changedFields = Object.keys(updates);
  Object.assign(passage, updates);
  await passage.save();

  const nextPublicIds = extractAssetPublicIds(passage);
  await cleanupReplacedAssets(previousPublicIds, nextPublicIds);

  await recordAuditLog({
    ...auditCtx,
    action: "PASSAGE_UPDATED",
    resourceType: "Passage",
    resourceId: passage._id,
    metadata: { title: passage.title, changedFields },
  });

  return passage.toObject();
};

export const deletePassage = async (id, auditCtx = {}) => {
  const passage = await Passage.findById(id).lean();
  if (!passage) {
    throw ApiError.notFound("Passage not found");
  }

  const hasLinkedQuestions = await Question.exists({ passageId: id });
  if (hasLinkedQuestions) {
    throw ApiError.conflict(
      "Cannot delete passage that still has linked questions; unlink or delete those questions first"
    );
  }

  const publicIds = extractAssetPublicIds(passage);
  await Passage.deleteOne({ _id: id });
  const unreferencedIds = await filterUnreferencedPublicIds(publicIds, {
    excludePassageId: id,
  });
  await destroyAssetsByPublicIds(unreferencedIds);

  await recordAuditLog({
    ...auditCtx,
    action: "PASSAGE_DELETED",
    resourceType: "Passage",
    resourceId: id,
    metadata: {
      title: passage.title,
      destroyedAssets: unreferencedIds.length,
      retainedSharedAssets: publicIds.length - unreferencedIds.length,
    },
  });

  return { id };
};
