import { Subject } from "../models/subject.model.js";
import { Chapter } from "../models/chapter.model.js";
import { Question } from "../models/question.model.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex, safeSlugify } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";

export const listSubjects = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 500 });
  const filter = {};

  if (typeof query.isActive === "boolean") {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: regex }, { code: regex }, { slug: regex }];
  }
  if (query.classLevel) {
    const subjectIds = await Chapter.distinct("subjectId", {
      isActive: true,
      classLevels: query.classLevel,
    });
    filter._id = { $in: subjectIds };
  }

  const [items, total] = await Promise.all([
    Subject.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Subject.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getSubjectById = async (id) => {
  const subject = await Subject.findById(id).lean();
  if (!subject) {
    throw ApiError.notFound("Subject not found");
  }

  const chapterCount = await Chapter.countDocuments({
    subjectId: id,
    isActive: true,
  });

  return { ...subject, chapterCount };
};

export const createSubject = async (payload, auditCtx = {}) => {
  const resolvedSlug = payload.slug || safeSlugify(payload.name, "sub");
  if (!resolvedSlug) {
    throw ApiError.badRequest("Could not generate a valid slug from subject name");
  }

  const existing = await Subject.findOne({
    $or: [{ slug: resolvedSlug }, { code: payload.code }],
  }).lean();

  if (existing) {
    if (existing.code === payload.code) {
      throw ApiError.conflict(`Subject with code "${payload.code}" already exists`);
    }
    throw ApiError.conflict(`Subject with slug "${resolvedSlug}" already exists`);
  }

  const subject = await Subject.create({
    name: payload.name,
    slug: resolvedSlug,
    code: payload.code,
    isActive: payload.isActive ?? true,
  });

  await recordAuditLog({
    ...auditCtx,
    action: "SUBJECT_CREATED",
    resourceType: "Subject",
    resourceId: subject._id,
    metadata: { name: subject.name, code: subject.code, slug: subject.slug },
  });

  return subject.toObject();
};

export const updateSubject = async (id, payload, auditCtx = {}) => {
  const subject = await Subject.findById(id);
  if (!subject) {
    throw ApiError.notFound("Subject not found");
  }

  const conflictChecks = [];
  if (payload.code && payload.code !== subject.code) {
    conflictChecks.push({ code: payload.code });
  }
  if (payload.slug && payload.slug !== subject.slug) {
    conflictChecks.push({ slug: payload.slug });
  }

  if (conflictChecks.length > 0) {
    const duplicate = await Subject.findOne({
      _id: { $ne: id },
      $or: conflictChecks,
    }).lean();

    if (duplicate) {
      throw ApiError.conflict("Another subject already uses that slug or code");
    }
  }

  const changedFields = Object.keys(payload);
  Object.assign(subject, payload);
  await subject.save();

  await recordAuditLog({
    ...auditCtx,
    action: "SUBJECT_UPDATED",
    resourceType: "Subject",
    resourceId: subject._id,
    metadata: { code: subject.code, changedFields },
  });

  return subject.toObject();
};

export const deleteSubject = async (id, auditCtx = {}) => {
  const subject = await Subject.findById(id).lean();
  if (!subject) {
    throw ApiError.notFound("Subject not found");
  }

  const [hasChapters, hasQuestions] = await Promise.all([
    Chapter.exists({ subjectId: id }),
    Question.exists({ subjectId: id }),
  ]);

  if (hasChapters || hasQuestions) {
    throw ApiError.conflict(
      "Cannot delete subject linked to existing chapters or questions; deactivate it instead"
    );
  }

  await Subject.deleteOne({ _id: id });

  await recordAuditLog({
    ...auditCtx,
    action: "SUBJECT_DELETED",
    resourceType: "Subject",
    resourceId: id,
    metadata: { name: subject.name, code: subject.code },
  });

  return { id };
};
