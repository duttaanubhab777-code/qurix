import { FunArena } from "../models/fun-arena.model.js";
import { Question } from "../models/question.model.js";
import { QUESTION_DOMAINS, QUESTION_STATUSES } from "../constants/question.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { escapeRegex, safeSlugify } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";

const normalizeSpotlights = (spotlights = []) => {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < spotlights.length; i += 1) {
    const s = spotlights[i];
    const title = String(s.title || "").trim();
    const slug = s.slug || safeSlugify(title, "spotlight");
    if (!title || !slug) {
      throw ApiError.badRequest("Each spotlight must have a valid title and slug");
    }
    if (seen.has(slug)) {
      throw ApiError.conflict(`Duplicate spotlight slug "${slug}"`);
    }
    seen.add(slug);
    out.push({
      title,
      slug,
      kind: s.kind || "topic",
      year: s.year ?? null,
      order: s.order ?? i,
      isActive: s.isActive ?? true,
    });
  }
  return out;
};

/**
 * Single aggregate over approved NON_ACADEMIC questions grouped by {categorySlug, topicSlug}.
 * Avoids N+1 queries when returning arena & spotlight counts.
 */
const fetchFunQuestionCounts = async (categorySlugs = null) => {
  const match = {
    domain: QUESTION_DOMAINS.NON_ACADEMIC,
    status: QUESTION_STATUSES.APPROVED,
  };
  if (Array.isArray(categorySlugs) && categorySlugs.length > 0) {
    match.categorySlug = { $in: categorySlugs };
  }

  const rows = await Question.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          categorySlug: "$categorySlug",
          topicSlug: { $ifNull: ["$topicSlug", ""] },
        },
        count: { $sum: 1 },
      },
    },
  ]);

  const byArena = new Map();
  for (const row of rows) {
    const arenaSlug = row._id?.categorySlug;
    if (!arenaSlug) continue;
    const topicSlug = String(row._id?.topicSlug || "").trim();
    if (!byArena.has(arenaSlug)) {
      byArena.set(arenaSlug, { total: 0, unsorted: 0, spotlights: new Map() });
    }
    const entry = byArena.get(arenaSlug);
    entry.total += row.count;
    if (!topicSlug) {
      entry.unsorted += row.count;
    } else {
      entry.spotlights.set(topicSlug, (entry.spotlights.get(topicSlug) || 0) + row.count);
    }
  }
  return byArena;
};

const attachCounts = (arenaDoc, countsMap, { includeInactiveSpotlights = false } = {}) => {
  const counts = countsMap.get(arenaDoc.slug) || {
    total: 0,
    unsorted: 0,
    spotlights: new Map(),
  };

  const rawSpotlights = (arenaDoc.spotlights || [])
    .filter((sp) => includeInactiveSpotlights || sp.isActive !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title));

  const spotlights = rawSpotlights.map((sp) => ({
    ...sp,
    questionCount: counts.spotlights.get(sp.slug) || 0,
  }));

  return {
    ...arenaDoc,
    questionCount: counts.total,
    unsortedCount: counts.unsorted,
    spotlights,
  };
};

export const listFunArenas = async (query = {}, { isPrivileged = false } = {}) => {
  const filter = {};
  if (!(isPrivileged && query.includeInactive)) {
    filter.isActive = true;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { name: regex },
      { slug: regex },
      { tagline: regex },
      { "spotlights.title": regex },
    ];
  }

  const arenas = await FunArena.find(filter)
    .sort({ order: 1, name: 1 })
    .lean();

  const slugs = arenas.map((a) => a.slug);
  const countsMap = slugs.length > 0 ? await fetchFunQuestionCounts(slugs) : new Map();

  const items = arenas.map((arena) =>
    attachCounts(arena, countsMap, {
      includeInactiveSpotlights: Boolean(isPrivileged && query.includeInactive),
    })
  );

  return { items, total: items.length };
};

export const getFunArenaBySlug = async (slug, { isPrivileged = false } = {}) => {
  const filter = { slug: String(slug || "").toLowerCase().trim() };
  if (!isPrivileged) filter.isActive = true;

  const arena = await FunArena.findOne(filter).lean();
  if (!arena) {
    throw ApiError.notFound("Fun arena not found");
  }

  const countsMap = await fetchFunQuestionCounts([arena.slug]);
  return attachCounts(arena, countsMap, { includeInactiveSpotlights: isPrivileged });
};

export const createFunArena = async (payload, auditCtx = {}) => {
  const slug = payload.slug || safeSlugify(payload.name, "arena");
  if (!slug) {
    throw ApiError.badRequest("Could not generate a valid slug from arena name");
  }

  const existing = await FunArena.findOne({ slug }).lean();
  if (existing) {
    throw ApiError.conflict(`Fun arena with slug "${slug}" already exists`);
  }

  const arena = await FunArena.create({
    name: payload.name,
    slug,
    icon: payload.icon || "🎬",
    accent: payload.accent || "violet",
    tagline: payload.tagline || "",
    order: payload.order ?? 0,
    isActive: payload.isActive ?? true,
    spotlights: normalizeSpotlights(payload.spotlights || []),
  });

  await recordAuditLog({
    ...auditCtx,
    action: "FUN_ARENA_CREATED",
    resourceType: "FunArena",
    resourceId: arena._id,
    metadata: { name: arena.name, slug: arena.slug },
  });

  return arena.toObject();
};

export const updateFunArena = async (id, payload, auditCtx = {}) => {
  const arena = await FunArena.findById(id);
  if (!arena) {
    throw ApiError.notFound("Fun arena not found");
  }

  if (payload.slug && payload.slug !== arena.slug) {
    const duplicate = await FunArena.findOne({ _id: { $ne: id }, slug: payload.slug }).lean();
    if (duplicate) {
      throw ApiError.conflict(`Another arena already uses slug "${payload.slug}"`);
    }
  }

  const updates = { ...payload };
  if (updates.spotlights) {
    updates.spotlights = normalizeSpotlights(updates.spotlights);
  }

  const changedFields = Object.keys(updates);
  Object.assign(arena, updates);
  await arena.save();

  await recordAuditLog({
    ...auditCtx,
    action: "FUN_ARENA_UPDATED",
    resourceType: "FunArena",
    resourceId: arena._id,
    metadata: { slug: arena.slug, changedFields },
  });

  return arena.toObject();
};

export const deleteFunArena = async (id, auditCtx = {}) => {
  const arena = await FunArena.findById(id);
  if (!arena) {
    throw ApiError.notFound("Fun arena not found");
  }

  const linkedCount = await Question.countDocuments({
    domain: QUESTION_DOMAINS.NON_ACADEMIC,
    categorySlug: arena.slug,
  });

  if (linkedCount > 0) {
    arena.isActive = false;
    await arena.save();

    await recordAuditLog({
      ...auditCtx,
      action: "FUN_ARENA_DEACTIVATED",
      resourceType: "FunArena",
      resourceId: arena._id,
      metadata: { slug: arena.slug, linkedQuestions: linkedCount, softDeleted: true },
    });

    return { id: arena._id.toString(), softDeleted: true, linkedQuestions: linkedCount };
  }

  await FunArena.deleteOne({ _id: id });

  await recordAuditLog({
    ...auditCtx,
    action: "FUN_ARENA_DELETED",
    resourceType: "FunArena",
    resourceId: id,
    metadata: { slug: arena.slug, softDeleted: false },
  });

  return { id: arena._id.toString(), softDeleted: false, linkedQuestions: 0 };
};

export const addSpotlight = async (arenaId, payload, auditCtx = {}) => {
  const arena = await FunArena.findById(arenaId);
  if (!arena) {
    throw ApiError.notFound("Fun arena not found");
  }

  const title = String(payload.title || "").trim();
  const slug = payload.slug || safeSlugify(title, "spotlight");
  if (!slug) {
    throw ApiError.badRequest("Could not generate a valid slug from spotlight title");
  }

  if (arena.spotlights.some((sp) => sp.slug === slug)) {
    throw ApiError.conflict(`Spotlight "${slug}" already exists in this arena`);
  }

  arena.spotlights.push({
    title,
    slug,
    kind: payload.kind || "topic",
    year: payload.year ?? null,
    order: payload.order ?? arena.spotlights.length,
    isActive: payload.isActive ?? true,
  });
  await arena.save();

  await recordAuditLog({
    ...auditCtx,
    action: "FUN_SPOTLIGHT_ADDED",
    resourceType: "FunArena",
    resourceId: arena._id,
    metadata: { arenaSlug: arena.slug, spotlightSlug: slug, title },
  });

  return arena.toObject();
};

export const updateSpotlight = async (arenaId, spotlightSlug, payload, auditCtx = {}) => {
  const arena = await FunArena.findById(arenaId);
  if (!arena) {
    throw ApiError.notFound("Fun arena not found");
  }

  const target = arena.spotlights.find((sp) => sp.slug === spotlightSlug);
  if (!target) {
    throw ApiError.notFound(`Spotlight "${spotlightSlug}" not found in this arena`);
  }

  if (payload.title !== undefined) target.title = payload.title;
  if (payload.kind !== undefined) target.kind = payload.kind;
  if (payload.year !== undefined) target.year = payload.year;
  if (payload.order !== undefined) target.order = payload.order;
  if (payload.isActive !== undefined) target.isActive = payload.isActive;

  await arena.save();

  await recordAuditLog({
    ...auditCtx,
    action: "FUN_SPOTLIGHT_UPDATED",
    resourceType: "FunArena",
    resourceId: arena._id,
    metadata: {
      arenaSlug: arena.slug,
      spotlightSlug,
      changedFields: Object.keys(payload),
    },
  });

  return arena.toObject();
};

export const deleteSpotlight = async (arenaId, spotlightSlug, auditCtx = {}) => {
  const arena = await FunArena.findById(arenaId);
  if (!arena) {
    throw ApiError.notFound("Fun arena not found");
  }

  const target = arena.spotlights.find((sp) => sp.slug === spotlightSlug);
  if (!target) {
    throw ApiError.notFound(`Spotlight "${spotlightSlug}" not found in this arena`);
  }

  const linkedCount = await Question.countDocuments({
    domain: QUESTION_DOMAINS.NON_ACADEMIC,
    categorySlug: arena.slug,
    topicSlug: spotlightSlug,
  });

  if (linkedCount > 0) {
    target.isActive = false;
    await arena.save();

    await recordAuditLog({
      ...auditCtx,
      action: "FUN_SPOTLIGHT_DEACTIVATED",
      resourceType: "FunArena",
      resourceId: arena._id,
      metadata: {
        arenaSlug: arena.slug,
        spotlightSlug,
        linkedQuestions: linkedCount,
        softDeleted: true,
      },
    });

    return { arena: arena.toObject(), softDeleted: true, linkedQuestions: linkedCount };
  }

  arena.spotlights = arena.spotlights.filter((sp) => sp.slug !== spotlightSlug);
  await arena.save();

  await recordAuditLog({
    ...auditCtx,
    action: "FUN_SPOTLIGHT_DELETED",
    resourceType: "FunArena",
    resourceId: arena._id,
    metadata: { arenaSlug: arena.slug, spotlightSlug, softDeleted: false },
  });

  return { arena: arena.toObject(), softDeleted: false, linkedQuestions: 0 };
};
