import { Exam } from "../models/exam.model.js";
import { Blueprint } from "../models/blueprint.model.js";
import { Question } from "../models/question.model.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";

export const listExams = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 500 });
  const filter = {};

  if (query.category) {
    filter.category = query.category;
  }
  if (typeof query.isActive === "boolean") {
    filter.isActive = query.isActive;
  } else if (typeof query.active === "boolean") {
    filter.isActive = query.active;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: regex }, { code: regex }, { description: regex }];
  }

  const [items, total] = await Promise.all([
    Exam.find(filter)
      .sort({ category: 1, name: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Exam.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getExamById = async (id) => {
  const exam = await Exam.findById(id).lean();
  if (!exam) {
    throw ApiError.notFound("Exam not found");
  }
  return exam;
};

export const createExam = async (payload, auditCtx = {}) => {
  const existing = await Exam.findOne({ code: payload.code }).lean();
  if (existing) {
    throw ApiError.conflict(`Exam with code "${payload.code}" already exists`);
  }

  const exam = await Exam.create({
    name: payload.name,
    code: payload.code,
    category: payload.category,
    description: payload.description ?? "",
    isActive: payload.isActive ?? true,
  });

  await recordAuditLog({
    ...auditCtx,
    action: "EXAM_CREATED",
    resourceType: "Exam",
    resourceId: exam._id,
    metadata: { name: exam.name, code: exam.code, category: exam.category },
  });

  return exam.toObject();
};

export const updateExam = async (id, payload, auditCtx = {}) => {
  const exam = await Exam.findById(id);
  if (!exam) {
    throw ApiError.notFound("Exam not found");
  }

  if (payload.code && payload.code !== exam.code) {
    const duplicate = await Exam.findOne({
      code: payload.code,
      _id: { $ne: id },
    }).lean();
    if (duplicate) {
      throw ApiError.conflict(`Exam with code "${payload.code}" already exists`);
    }
  }

  const changedFields = Object.keys(payload);
  Object.assign(exam, payload);
  await exam.save();

  await recordAuditLog({
    ...auditCtx,
    action: "EXAM_UPDATED",
    resourceType: "Exam",
    resourceId: exam._id,
    metadata: { code: exam.code, changedFields },
  });

  return exam.toObject();
};

export const deleteExam = async (id, auditCtx = {}) => {
  const exam = await Exam.findById(id).lean();
  if (!exam) {
    throw ApiError.notFound("Exam not found");
  }

  const [hasBlueprints, hasQuestions] = await Promise.all([
    Blueprint.exists({ examId: id }),
    Question.exists({ "academic.examIds": id }),
  ]);

  if (hasBlueprints || hasQuestions) {
    throw ApiError.conflict(
      "Cannot delete exam linked to existing blueprints or questions; deactivate it instead"
    );
  }

  await Exam.deleteOne({ _id: id });

  await recordAuditLog({
    ...auditCtx,
    action: "EXAM_DELETED",
    resourceType: "Exam",
    resourceId: id,
    metadata: { name: exam.name, code: exam.code },
  });

  return { id };
};
