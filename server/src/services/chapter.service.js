import { Chapter } from "../models/chapter.model.js";
import { Subject } from "../models/subject.model.js";
import { AcademicQuestion } from "../models/question.model.js";
import { Passage } from "../models/passage.model.js";
import { Blueprint } from "../models/blueprint.model.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex, safeSlugify } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";

const normalizeTopics = (topics = []) => {
  const seen = new Set();
  const normalized = [];

  for (const item of topics) {
    const title = String(item.title || "").trim();
    const slug = item.slug || safeSlugify(title, "topic");
    if (!title || !slug) {
      throw ApiError.badRequest("Each topic must have a valid title and slug");
    }
    if (seen.has(slug)) {
      throw ApiError.conflict(`Duplicate topic slug "${slug}" in chapter payload`);
    }
    seen.add(slug);
    normalized.push({ title, slug });
  }

  return normalized;
};

const normalizeClassLevels = (levels = []) =>
  [...new Set(levels.map((l) => l.trim()).filter(Boolean))];

export const listChapters = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, {
    defaultLimit: 50,
    maxLimit: 500,
  });
  const filter = {};

  if (query.subjectId) {
    filter.subjectId = query.subjectId;
  }
  if (query.classLevel) {
    filter.classLevels = query.classLevel;
  }
  if (query.term) {
    filter.term = query.term;
  }
  if (typeof query.isActive === "boolean") {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { title: regex },
      { slug: regex },
      { "topics.title": regex },
    ];
  }

  const [items, total] = await Promise.all([
    Chapter.find(filter)
      .populate("subjectId", "name slug code")
      .sort({ order: 1, title: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Chapter.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getChapterById = async (id) => {
  const chapter = await Chapter.findById(id)
    .populate("subjectId", "name slug code")
    .lean();

  if (!chapter) {
    throw ApiError.notFound("Chapter not found");
  }
  return chapter;
};

export const createChapter = async (payload, auditCtx = {}) => {
  const subjectExists = await Subject.exists({ _id: payload.subjectId });
  if (!subjectExists) {
    throw ApiError.notFound("Parent subject not found");
  }

  const resolvedSlug = payload.slug || safeSlugify(payload.title, "ch");
  if (!resolvedSlug) {
    throw ApiError.badRequest("Could not generate a valid slug from chapter title");
  }

  const duplicate = await Chapter.findOne({
    subjectId: payload.subjectId,
    slug: resolvedSlug,
  }).lean();

  if (duplicate) {
    throw ApiError.conflict(
      `Chapter with slug "${resolvedSlug}" already exists in this subject`
    );
  }

  const chapter = await Chapter.create({
    subjectId: payload.subjectId,
    title: payload.title,
    slug: resolvedSlug,
    classLevels: normalizeClassLevels(payload.classLevels),
    term: payload.term ?? null,
    order: payload.order ?? 0,
    topics: normalizeTopics(payload.topics),
    isActive: payload.isActive ?? true,
  });

  await recordAuditLog({
    ...auditCtx,
    action: "CHAPTER_CREATED",
    resourceType: "Chapter",
    resourceId: chapter._id,
    metadata: {
      subjectId: chapter.subjectId.toString(),
      title: chapter.title,
      slug: chapter.slug,
      term: chapter.term,
    },
  });

  return chapter.toObject();
};

export const updateChapter = async (id, payload, auditCtx = {}) => {
  const chapter = await Chapter.findById(id);
  if (!chapter) {
    throw ApiError.notFound("Chapter not found");
  }

  const targetSubjectId = payload.subjectId || chapter.subjectId.toString();
  const targetSlug = payload.slug || chapter.slug;

  if (payload.subjectId && payload.subjectId !== chapter.subjectId.toString()) {
    const subjectExists = await Subject.exists({ _id: payload.subjectId });
    if (!subjectExists) {
      throw ApiError.notFound("Target subject not found");
    }
  }

  if (payload.subjectId || payload.slug) {
    const duplicate = await Chapter.findOne({
      _id: { $ne: id },
      subjectId: targetSubjectId,
      slug: targetSlug,
    }).lean();

    if (duplicate) {
      throw ApiError.conflict(
        `Chapter with slug "${targetSlug}" already exists in this subject`
      );
    }
  }

  const updates = { ...payload };
  if (updates.classLevels) {
    updates.classLevels = normalizeClassLevels(updates.classLevels);
  }
  if (updates.topics) {
    updates.topics = normalizeTopics(updates.topics);
  }

  const changedFields = Object.keys(updates);
  Object.assign(chapter, updates);
  await chapter.save();

  await recordAuditLog({
    ...auditCtx,
    action: "CHAPTER_UPDATED",
    resourceType: "Chapter",
    resourceId: chapter._id,
    metadata: { slug: chapter.slug, changedFields },
  });

  return chapter.toObject();
};

export const addChapterTopic = async (chapterId, topicPayload, auditCtx = {}) => {
  const chapter = await Chapter.findById(chapterId);
  if (!chapter) {
    throw ApiError.notFound("Chapter not found");
  }

  const title = topicPayload.title.trim();
  const slug = topicPayload.slug || safeSlugify(title, "topic");
  if (!slug) {
    throw ApiError.badRequest("Could not generate a valid slug from topic title");
  }

  const alreadyExists = chapter.topics.some((t) => t.slug === slug);
  if (alreadyExists) {
    throw ApiError.conflict(`Topic "${slug}" already exists in this chapter`);
  }

  chapter.topics.push({ title, slug });
  await chapter.save();

  await recordAuditLog({
    ...auditCtx,
    action: "CHAPTER_TOPIC_ADDED",
    resourceType: "Chapter",
    resourceId: chapter._id,
    metadata: { topicTitle: title, topicSlug: slug },
  });

  return chapter.toObject();
};

export const removeChapterTopic = async (chapterId, topicSlug, auditCtx = {}) => {
  const chapter = await Chapter.findById(chapterId);
  if (!chapter) {
    throw ApiError.notFound("Chapter not found");
  }

  const initialLength = chapter.topics.length;
  chapter.topics = chapter.topics.filter((t) => t.slug !== topicSlug);

  if (chapter.topics.length === initialLength) {
    throw ApiError.notFound(`Topic "${topicSlug}" not found in this chapter`);
  }

  await chapter.save();

  await recordAuditLog({
    ...auditCtx,
    action: "CHAPTER_TOPIC_REMOVED",
    resourceType: "Chapter",
    resourceId: chapter._id,
    metadata: { topicSlug },
  });

  return chapter.toObject();
};

export const deleteChapter = async (id, auditCtx = {}) => {
  const chapter = await Chapter.findById(id).lean();
  if (!chapter) {
    throw ApiError.notFound("Chapter not found");
  }

  const [linkedQuestions, linkedPassages, linkedBlueprints] = await Promise.all([
    AcademicQuestion.countDocuments({ chapterId: id }),
    Passage.countDocuments({ chapterId: id }),
    Blueprint.countDocuments({
      $or: [
        { "sections.selectionRules.chapterIds": id },
        { "sections.selectionRules.chapterRules.weightages.chapterId": id },
      ],
    }),
  ]);

  if (linkedQuestions > 0) {
    throw ApiError.conflict(
      `Cannot delete chapter: ${linkedQuestions} question(s) (including drafts/archived) are still linked to it; move or delete them first, or deactivate the chapter`
    );
  }
  if (linkedPassages > 0) {
    throw ApiError.conflict(
      `Cannot delete chapter: ${linkedPassages} passage(s) are still linked to it; unlink or delete them first`
    );
  }
  if (linkedBlueprints > 0) {
    throw ApiError.conflict(
      `Cannot delete chapter: referenced by ${linkedBlueprints} exam blueprint(s); remove it from the blueprint first`
    );
  }

  await Chapter.deleteOne({ _id: id });

  await recordAuditLog({
    ...auditCtx,
    action: "CHAPTER_DELETED",
    resourceType: "Chapter",
    resourceId: id,
    metadata: { title: chapter.title, slug: chapter.slug },
  });

  return { id };
};
