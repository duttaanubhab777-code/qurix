import { Chapter } from "../models/chapter.model.js";
import { Subject } from "../models/subject.model.js";
import { AcademicQuestion } from "../models/question.model.js";
import { Passage } from "../models/passage.model.js";
import { Blueprint } from "../models/blueprint.model.js";
import { Test } from "../models/test.model.js";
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

  if (query.subjectIds) {
    const ids = String(query.subjectIds)
      .split(",")
      .map((v) => v.trim())
      .filter((v) => /^[a-f\d]{24}$/i.test(v));
    if (ids.length > 0) filter.subjectId = { $in: ids };
  } else if (query.subjectId) {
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
      { aliases: regex },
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

  const aliases = [
    ...new Set((payload.aliases || []).map((a) => String(a || "").trim()).filter(Boolean)),
  ];

  const chapter = await Chapter.create({
    subjectId: payload.subjectId,
    title: payload.title,
    slug: resolvedSlug,
    aliases,
    classLevels: normalizeClassLevels(payload.classLevels),
    term: payload.term ?? null,
    order: payload.order ?? 0,
    topics: normalizeTopics(payload.topics),
    isActive: payload.isActive ?? true,
  });

  if (payload.linkToSubjectBlueprints !== false) {
    const bps = await Blueprint.find({ "sections.subjectId": chapter.subjectId });
    for (const bp of bps) {
      let modified = false;
      for (const sec of bp.sections || []) {
        if (
          String(sec.subjectId) === String(chapter.subjectId) &&
          Array.isArray(sec.selectionRules?.chapterIds) &&
          sec.selectionRules.chapterIds.length > 0 &&
          !sec.selectionRules.chapterIds.some((cid) => String(cid) === String(chapter._id))
        ) {
          sec.selectionRules.chapterIds.push(chapter._id);
          modified = true;
        }
      }
      if (modified) {
        await bp.save();
      }
    }
  }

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

export const mergeChapters = async (sourceId, targetId, auditCtx = {}) => {
  if (String(sourceId) === String(targetId)) {
    throw ApiError.badRequest("Source and target chapters must be different");
  }

  const [source, target] = await Promise.all([
    Chapter.findById(sourceId),
    Chapter.findById(targetId),
  ]);

  if (!source) throw ApiError.notFound("Source chapter not found");
  if (!target) throw ApiError.notFound("Target chapter not found");

  if (String(source.subjectId) !== String(target.subjectId)) {
    throw ApiError.badRequest("Cannot merge chapters from different subjects");
  }

  const [qRes, pRes, tRes] = await Promise.all([
    AcademicQuestion.updateMany({ chapterId: source._id }, { $set: { chapterId: target._id } }),
    Passage.updateMany({ chapterId: source._id }, { $set: { chapterId: target._id } }),
    Test.updateMany(
      { chapterIds: source._id },
      { $addToSet: { chapterIds: target._id } }
    ),
  ]);

  await Test.updateMany(
    { chapterIds: source._id },
    { $pull: { chapterIds: source._id } }
  );

  // Update all Blueprints referencing source._id
  const blueprints = await Blueprint.find({
    $or: [
      { "sections.selectionRules.chapterIds": source._id },
      { "sections.selectionRules.chapterRules.weightages.chapterId": source._id },
    ],
  });

  let updatedBlueprints = 0;
  for (const bp of blueprints) {
    let changed = false;
    for (const sec of bp.sections || []) {
      const cids = sec.selectionRules?.chapterIds;
      if (Array.isArray(cids) && cids.some((id) => String(id) === String(source._id))) {
        const nextIds = [];
        const seen = new Set();
        for (const id of cids) {
          const mapped = String(id) === String(source._id) ? target._id : id;
          const key = String(mapped);
          if (!seen.has(key)) {
            seen.add(key);
            nextIds.push(mapped);
          }
        }
        sec.selectionRules.chapterIds = nextIds;
        changed = true;
      }

      const weightages = sec.selectionRules?.chapterRules?.weightages;
      if (Array.isArray(weightages)) {
        for (const w of weightages) {
          if (String(w.chapterId) === String(source._id)) {
            w.chapterId = target._id;
            changed = true;
          }
        }
      }
    }
    if (changed) {
      await bp.save();
      updatedBlueprints += 1;
    }
  }

  // Merge topics and aliases onto target
  const existingTopicSlugs = new Set((target.topics || []).map((t) => t.slug));
  for (const t of source.topics || []) {
    if (!existingTopicSlugs.has(t.slug)) {
      target.topics.push(t);
      existingTopicSlugs.add(t.slug);
    }
  }
  const aliasSet = new Set([
    ...(target.aliases || []),
    ...(source.aliases || []),
    source.title,
  ].map((a) => String(a || "").trim()).filter((a) => a && a.toLowerCase() !== target.title.toLowerCase()));
  target.aliases = [...aliasSet];
  await target.save();

  await Chapter.findByIdAndDelete(source._id);

  await recordAuditLog({
    ...auditCtx,
    action: "CHAPTER_MERGED",
    resourceType: "Chapter",
    resourceId: target._id,
    metadata: {
      sourceChapterId: source._id.toString(),
      sourceTitle: source.title,
      targetTitle: target.title,
      movedQuestions: qRes.modifiedCount || 0,
      movedPassages: pRes.modifiedCount || 0,
      updatedBlueprints,
      updatedTests: tRes.modifiedCount || 0,
    },
  });

  return {
    mergedInto: target.toObject(),
    movedQuestions: qRes.modifiedCount || 0,
    movedPassages: pRes.modifiedCount || 0,
    updatedBlueprints,
    updatedTests: tRes.modifiedCount || 0,
  };
};
