import { Blueprint } from "../models/blueprint.model.js";
import { Exam } from "../models/exam.model.js";
import { BLUEPRINT_STATUSES } from "../constants/pattern.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";

export const listBlueprints = async (query = {}, { isPrivileged = false } = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 500 });
  const filter = {};

  if (!isPrivileged) {
    filter.status = BLUEPRINT_STATUSES.PUBLISHED;
  } else if (query.status) {
    filter.status = query.status;
  }

  if (query.domain) filter.domain = query.domain;
  if (query.examId) filter.examId = query.examId;
  if (query.categorySlug) filter.categorySlug = query.categorySlug;
  if (query.term) filter.term = query.term;
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: regex }, { code: regex }];
  }

  const [items, total] = await Promise.all([
    Blueprint.find(filter)
      .populate("examId", "name code category")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Blueprint.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getBlueprintById = async (id, { isPrivileged = false } = {}) => {
  const blueprint = await Blueprint.findById(id)
    .populate("examId", "name code category")
    .lean();

  if (!blueprint) {
    throw ApiError.notFound("Blueprint not found");
  }
  if (!isPrivileged && blueprint.status !== BLUEPRINT_STATUSES.PUBLISHED) {
    throw ApiError.notFound("Blueprint not found");
  }
  return blueprint;
};

export const createBlueprint = async (payload, auditCtx = {}) => {
  if (payload.examId) {
    const examExists = await Exam.exists({ _id: payload.examId });
    if (!examExists) {
      throw ApiError.notFound("Referenced exam not found");
    }
  }

  const existing = await Blueprint.findOne({
    code: payload.code,
    version: payload.version ?? 1,
  }).lean();

  if (existing) {
    throw ApiError.conflict(
      `Blueprint "${payload.code}" v${payload.version ?? 1} already exists`
    );
  }

  const status = payload.status || BLUEPRINT_STATUSES.DRAFT;
  const blueprint = await Blueprint.create({
    ...payload,
    status,
    publishedAt: status === BLUEPRINT_STATUSES.PUBLISHED ? new Date() : null,
    createdBy: auditCtx.actorId,
  });

  await recordAuditLog({
    ...auditCtx,
    action: "BLUEPRINT_CREATED",
    resourceType: "Blueprint",
    resourceId: blueprint._id,
    metadata: { code: blueprint.code, version: blueprint.version, status },
  });

  return blueprint.toObject();
};

export const updateBlueprint = async (id, payload, auditCtx = {}) => {
  const blueprint = await Blueprint.findById(id);
  if (!blueprint) {
    throw ApiError.notFound("Blueprint not found");
  }

  const changedFields = Object.keys(payload);
  Object.assign(blueprint, payload);
  await blueprint.save();

  await recordAuditLog({
    ...auditCtx,
    action: "BLUEPRINT_UPDATED",
    resourceType: "Blueprint",
    resourceId: blueprint._id,
    metadata: { code: blueprint.code, changedFields },
  });

  return blueprint.toObject();
};

export const updateBlueprintStatus = async (id, status, auditCtx = {}) => {
  const blueprint = await Blueprint.findById(id);
  if (!blueprint) {
    throw ApiError.notFound("Blueprint not found");
  }

  const previousStatus = blueprint.status;
  blueprint.status = status;
  if (status === BLUEPRINT_STATUSES.PUBLISHED && !blueprint.publishedAt) {
    blueprint.publishedAt = new Date();
  }
  await blueprint.save();

  await recordAuditLog({
    ...auditCtx,
    action: `BLUEPRINT_${status}`,
    resourceType: "Blueprint",
    resourceId: blueprint._id,
    metadata: { code: blueprint.code, previousStatus, newStatus: status },
  });

  return blueprint.toObject();
};

export const deleteBlueprint = async (id, auditCtx = {}) => {
  const blueprint = await Blueprint.findById(id).lean();
  if (!blueprint) {
    throw ApiError.notFound("Blueprint not found");
  }

  await Blueprint.deleteOne({ _id: id });

  await recordAuditLog({
    ...auditCtx,
    action: "BLUEPRINT_DELETED",
    resourceType: "Blueprint",
    resourceId: id,
    metadata: { code: blueprint.code, version: blueprint.version },
  });

  return { id };
};
