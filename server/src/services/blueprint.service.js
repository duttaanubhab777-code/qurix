import { Blueprint } from "../models/blueprint.model.js";
import { Exam } from "../models/exam.model.js";
import { Subject } from "../models/subject.model.js";
import { Chapter } from "../models/chapter.model.js";
import { Question } from "../models/question.model.js";
import { QUESTION_DOMAINS, QUESTION_STATUSES } from "../constants/question.constants.js";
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

  const andClauses = [];
  if (query.domain) filter.domain = query.domain;
  if (query.examIds) {
    const ids = String(query.examIds)
      .split(",")
      .map((v) => v.trim())
      .filter((v) => /^[a-f\d]{24}$/i.test(v));
    if (ids.length > 0) filter.examId = { $in: ids };
  } else if (query.examId) {
    filter.examId = query.examId;
  }
  if (query.categorySlug) filter.categorySlug = query.categorySlug;
  if (query.term) filter.term = query.term;
  if (query.classLevel) {
    andClauses.push({
      $or: [
        { classLevels: { $size: 0 } },
        { classLevels: { $exists: false } },
        { classLevels: query.classLevel },
      ],
    });
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    andClauses.push({ $or: [{ title: regex }, { code: regex }] });
  }
  if (andClauses.length > 0) {
    filter.$and = andClauses;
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


const validateBlueprintIntegrity = ({ sections = [], totalMarks }) => {
  if (!Array.isArray(sections) || sections.length === 0) {
    throw ApiError.badRequest("Blueprint must contain at least one section");
  }

  const seenKeys = new Set();
  let computedTotalMarks = 0;

  for (const sec of sections) {
    const key = String(sec.key || "").trim().toUpperCase();
    if (!key) {
      throw ApiError.badRequest("Every blueprint section must have a non-empty key");
    }
    if (seenKeys.has(key)) {
      throw ApiError.badRequest(`Duplicate section key "${key}" is not allowed in a blueprint`);
    }
    seenKeys.add(key);

    const qCount = Number(sec.questionCount || 0);
    if (!Number.isInteger(qCount) || qCount < 1) {
      throw ApiError.badRequest(`Section "${key}" must have questionCount >= 1`);
    }

    if (sec.attemptLimit !== null && sec.attemptLimit !== undefined) {
      const limit = Number(sec.attemptLimit);
      if (!Number.isInteger(limit) || limit < 1 || limit > qCount) {
        throw ApiError.badRequest(
          `Section "${key}" attemptLimit (${limit}) must be between 1 and questionCount (${qCount})`
        );
      }
    }

    const effectiveCount = sec.attemptLimit ? Number(sec.attemptLimit) : qCount;
    const positiveMarks = Number(sec.marking?.positive ?? 0);
    computedTotalMarks += effectiveCount * positiveMarks;
  }

  if (Math.abs(computedTotalMarks - Number(totalMarks)) > 0.01) {
    throw ApiError.badRequest(
      `Blueprint totalMarks (${totalMarks}) must equal the sum of section marks (${computedTotalMarks})`
    );
  }
};

const assertEnoughApprovedQuestionsForBlueprint = async (blueprint) => {
  let bpExam = null;
  if (blueprint.domain === QUESTION_DOMAINS.ACADEMIC && blueprint.examId) {
    bpExam = await Exam.findById(blueprint.examId).select("code").lean();
  }

  for (const sec of blueprint.sections || []) {
    const rules = sec.selectionRules || {};
    const qFilter = {
      domain: blueprint.domain,
      status: QUESTION_STATUSES.APPROVED,
      type: { $in: rules.questionTypes || [] },
    };

    if (blueprint.domain === QUESTION_DOMAINS.ACADEMIC && blueprint.examId) {
      if (bpExam?.code) {
        qFilter.$or = [
          { "academic.examIds": blueprint.examId },
          { "source.examCode": bpExam.code.toUpperCase() },
        ];
      } else {
        qFilter["academic.examIds"] = blueprint.examId;
      }
    }
    if (rules.subjectIds?.length > 0) {
      qFilter.subjectId = { $in: rules.subjectIds };
    }
    if (rules.chapterIds?.length > 0) {
      qFilter.chapterId = { $in: rules.chapterIds };
    }
    if (rules.natures?.length > 0) {
      qFilter.nature = { $in: rules.natures };
    }
    if (rules.marksFilter !== null && rules.marksFilter !== undefined && Number(rules.marksFilter) > 0) {
      qFilter["marks.positive"] = Number(rules.marksFilter);
    }
    if (blueprint.domain === QUESTION_DOMAINS.NON_ACADEMIC && blueprint.categorySlug) {
      qFilter.categorySlug = blueprint.categorySlug;
    }
    if (blueprint.term) {
      qFilter["academic.term"] = blueprint.term;
    }

    const available = await Question.countDocuments(qFilter);
    if (available < sec.questionCount) {
      let excludedNote = "";
      if (blueprint.domain === QUESTION_DOMAINS.ACADEMIC && blueprint.examId) {
        const baseWithoutExam = { ...qFilter };
        delete baseWithoutExam.$or;
        delete baseWithoutExam["academic.examIds"];
        const untaggedExcluded = await Question.countDocuments({
          ...baseWithoutExam,
          $and: [
            { $or: [{ "academic.examIds": { $exists: false } }, { "academic.examIds": { $size: 0 } }] },
            { $or: [{ "source.examCode": { $exists: false } }, { "source.examCode": null }, { "source.examCode": "" }] },
          ],
        });
        if (untaggedExcluded > 0) {
          excludedNote = ` (${untaggedExcluded} matching question(s) excluded because they have no exam tag [academic.examIds / source.examCode])`;
        }
      }
      throw ApiError.badRequest(
        `Cannot publish blueprint: insufficient approved questions for section "${sec.key}" (required ${sec.questionCount}, available ${available})${excludedNote}`
      );
    }
  }
};

const validateBlueprintReferences = async ({ examId, sections } = {}) => {
  if (examId) {
    const examExists = await Exam.exists({ _id: examId });
    if (!examExists) {
      throw ApiError.notFound("Referenced exam not found");
    }
  }

  if (Array.isArray(sections) && sections.length > 0) {
    const subjectIdSet = new Set();
    const chapterIdSet = new Set();

    for (const sec of sections) {
      for (const sid of sec.selectionRules?.subjectIds || []) {
        subjectIdSet.add(String(sid));
      }
      for (const cid of sec.selectionRules?.chapterIds || []) {
        chapterIdSet.add(String(cid));
      }
    }

    if (subjectIdSet.size > 0) {
      const subjectIds = [...subjectIdSet];
      const foundSubjects = await Subject.countDocuments({ _id: { $in: subjectIds } });
      if (foundSubjects !== subjectIds.length) {
        throw ApiError.badRequest("One or more referenced subjects do not exist");
      }
    }

    if (chapterIdSet.size > 0) {
      const chapterIds = [...chapterIdSet];
      const foundChapters = await Chapter.countDocuments({ _id: { $in: chapterIds } });
      if (foundChapters !== chapterIds.length) {
        throw ApiError.badRequest("One or more referenced chapters do not exist");
      }
    }
  }
};

export const createBlueprint = async (payload, auditCtx = {}) => {
  await validateBlueprintReferences({
    examId: payload.examId,
    sections: payload.sections,
  });

  const existing = await Blueprint.findOne({
    code: payload.code,
    version: payload.version ?? 1,
  }).lean();

  if (existing) {
    throw ApiError.conflict(
      `Blueprint "${payload.code}" v${payload.version ?? 1} already exists`
    );
  }

  validateBlueprintIntegrity({
    sections: payload.sections,
    totalMarks: payload.totalMarks,
  });

  const status = payload.status || BLUEPRINT_STATUSES.DRAFT;
  if (status === BLUEPRINT_STATUSES.PUBLISHED) {
    await assertEnoughApprovedQuestionsForBlueprint(payload);
  }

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

  await validateBlueprintReferences({
    examId: payload.examId,
    sections: payload.sections,
  });

  const nextSections = payload.sections ?? blueprint.sections;
  const nextTotalMarks = payload.totalMarks ?? blueprint.totalMarks;
  validateBlueprintIntegrity({
    sections: nextSections,
    totalMarks: nextTotalMarks,
  });

  const changedFields = Object.keys(payload);

  // Bug #21: Never mutate a PUBLISHED blueprint in place; create a new DRAFT version (version + 1)
  if (blueprint.status === BLUEPRINT_STATUSES.PUBLISHED) {
    const latest = await Blueprint.findOne({ code: blueprint.code })
      .sort({ version: -1 })
      .select("version")
      .lean();
    const nextVersion = (latest?.version || blueprint.version || 1) + 1;
    const baseObj = blueprint.toObject();
    delete baseObj._id;
    delete baseObj.createdAt;
    delete baseObj.updatedAt;
    delete baseObj.__v;

    const newVersionDoc = await Blueprint.create({
      ...baseObj,
      ...payload,
      version: nextVersion,
      status: BLUEPRINT_STATUSES.DRAFT,
      publishedAt: null,
      createdBy: auditCtx.actorId || blueprint.createdBy,
    });

    await recordAuditLog({
      ...auditCtx,
      action: "BLUEPRINT_VERSION_CREATED",
      resourceType: "Blueprint",
      resourceId: newVersionDoc._id,
      metadata: {
        code: newVersionDoc.code,
        fromVersion: blueprint.version,
        newVersion: nextVersion,
        changedFields,
      },
    });

    return newVersionDoc.toObject();
  }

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

  if (status === BLUEPRINT_STATUSES.PUBLISHED) {
    validateBlueprintIntegrity({
      sections: blueprint.sections,
      totalMarks: blueprint.totalMarks,
    });
    await assertEnoughApprovedQuestionsForBlueprint(blueprint.toObject());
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
