import { Board } from "../models/board.model.js";
import { GradeClass } from "../models/grade-class.model.js";
import { AcademicSession } from "../models/academic-session.model.js";
import { CurriculumVersion } from "../models/curriculum-version.model.js";
import { CurriculumSubject } from "../models/curriculum-subject.model.js";
import { CurriculumChapter } from "../models/curriculum-chapter.model.js";
import { Subject } from "../models/subject.model.js";
import { Chapter } from "../models/chapter.model.js";
import {
  BOARD_STATUSES,
  ACADEMIC_SESSION_STATUSES,
  CURRICULUM_VERSION_STATUSES,
} from "../constants/curriculum.constants.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex, slugify } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";

const isStaffRole = (role) => {
  const r = normalizeRole(role);
  return r === ROLES.TEACHER || r === ROLES.ADMIN || r === ROLES.SUPER_ADMIN;
};

const isAdminRole = (role) => {
  const r = normalizeRole(role);
  return r === ROLES.ADMIN || r === ROLES.SUPER_ADMIN;
};

const EDITABLE_VERSION_STATUSES = new Set([
  CURRICULUM_VERSION_STATUSES.DRAFT,
  CURRICULUM_VERSION_STATUSES.UNDER_REVIEW,
]);

const isSafeHttpUrl = (val) => {
  if (!val) return true;
  try {
    const parsed = new URL(String(val).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const pickAllowed = (source = {}, allowedKeys = []) => {
  const out = {};
  for (const key of allowedKeys) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
};

const sanitizeSourceReferences = (refs = []) => {
  if (!Array.isArray(refs)) return [];
  return refs.map((ref) => {
    const url = String(ref?.url || "").trim();
    const documentAssetUrl = String(ref?.documentAssetUrl || "").trim();
    if (!isSafeHttpUrl(url)) {
      throw ApiError.badRequest(`Invalid or unsafe source reference URL: '${url}'`);
    }
    if (!isSafeHttpUrl(documentAssetUrl)) {
      throw ApiError.badRequest(
        `Invalid or unsafe source documentAssetUrl: '${documentAssetUrl}'`
      );
    }
    return {
      title: String(ref?.title || "").trim(),
      url,
      issuingAuthority: String(ref?.issuingAuthority || "").trim(),
      sourceType: ref?.sourceType || "SYLLABUS",
      verificationStatus: ref?.verificationStatus || "UNVERIFIED",
      documentCode: String(ref?.documentCode || "").trim(),
      documentAssetUrl,
      publishedDate: ref?.publishedDate || null,
      effectiveDate: ref?.effectiveDate || null,
      retrievedAt: ref?.retrievedAt || null,
      notes: String(ref?.notes || "").trim(),
    };
  });
};

export const evaluateCurriculumPublishReadiness = ({
  version,
  subjectCount = 0,
  chapterCount = 0,
}) => {
  const errors = [];
  if (subjectCount < 1) {
    errors.push("At least one active curriculum subject is required before publishing.");
  }
  if (chapterCount < 1) {
    errors.push("At least one active curriculum chapter is required before publishing.");
  }

  const refs = Array.isArray(version?.sourceReferences) ? version.sourceReferences : [];
  const validOfficialRefs = refs.filter((sr) => {
    const hasTitle = Boolean(String(sr?.title || "").trim());
    const hasAuthority = Boolean(String(sr?.issuingAuthority || "").trim());
    const hasLocator = Boolean(
      (sr?.url && isSafeHttpUrl(sr.url)) ||
        String(sr?.documentCode || "").trim() ||
        (sr?.documentAssetUrl && isSafeHttpUrl(sr.documentAssetUrl))
    );
    return hasTitle && hasAuthority && hasLocator;
  });

  if (validOfficialRefs.length < 1) {
    errors.push(
      "At least one official source reference with title, issuingAuthority, and a valid http(s) URL, documentCode, or documentAssetUrl is required before publishing."
    );
  }

  return {
    isReady: errors.length === 0,
    errors,
    subjectCount,
    chapterCount,
    sourceReferenceCount: refs.length,
    validSourceReferenceCount: validOfficialRefs.length,
  };
};

// ---------------------------------------------------------------------------
// 1. BOARDS
// ---------------------------------------------------------------------------
export const listBoards = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.boardType) filter.boardType = query.boardType;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: rx }, { shortName: rx }, { code: rx }, { state: rx }];
  }

  const [boards, total] = await Promise.all([
    Board.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Board.countDocuments(filter),
  ]);

  return { boards, meta: buildPaginationMeta({ page, limit, total }) };
};

export const createBoard = async (payload, actorId, auditCtx = {}) => {
  const code = String(payload.code).trim().toUpperCase();
  if (payload.websiteUrl && !isSafeHttpUrl(payload.websiteUrl)) {
    throw ApiError.badRequest("Board websiteUrl must be a valid http:// or https:// URL");
  }

  const exists = await Board.exists({ code });
  if (exists) {
    throw ApiError.conflict(`Board with code '${code}' already exists`);
  }

  const safeData = pickAllowed(payload, [
    "name",
    "shortName",
    "country",
    "state",
    "boardType",
    "websiteUrl",
    "description",
  ]);

  const board = await Board.create({
    ...safeData,
    code,
    shortName: safeData.shortName || code,
    createdBy: actorId || null,
    updatedBy: actorId || null,
  });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "BOARD_CREATED",
    resourceType: "Board",
    resourceId: board._id,
    after: { name: board.name, code: board.code, boardType: board.boardType },
  });

  return board.toObject();
};

export const updateBoard = async (boardId, payload, actorId, auditCtx = {}) => {
  const existing = await Board.findById(boardId).lean();
  if (!existing) throw ApiError.notFound("Board not found");

  if (payload.websiteUrl && !isSafeHttpUrl(payload.websiteUrl)) {
    throw ApiError.badRequest("Board websiteUrl must be a valid http:// or https:// URL");
  }

  const safeUpdates = pickAllowed(payload, [
    "name",
    "shortName",
    "code",
    "country",
    "state",
    "boardType",
    "websiteUrl",
    "description",
    "status",
  ]);

  if (safeUpdates.code) {
    safeUpdates.code = String(safeUpdates.code).trim().toUpperCase();
    if (safeUpdates.code !== existing.code) {
      const dup = await Board.exists({ code: safeUpdates.code, _id: { $ne: boardId } });
      if (dup) throw ApiError.conflict(`Board code '${safeUpdates.code}' already exists`);
    }
  }

  const updated = await Board.findByIdAndUpdate(
    boardId,
    { $set: { ...safeUpdates, updatedBy: actorId || null } },
    { returnDocument: "after", runValidators: true }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action:
      safeUpdates.status === BOARD_STATUSES.ARCHIVED ? "BOARD_ARCHIVED" : "BOARD_UPDATED",
    resourceType: "Board",
    resourceId: updated._id,
    before: { name: existing.name, status: existing.status },
    after: { name: updated.name, status: updated.status },
  });

  return updated;
};

// ---------------------------------------------------------------------------
// 2. GRADE CLASSES
// ---------------------------------------------------------------------------
export const listGradeClasses = async (query = {}) => {
  const filter = {};
  if (query.status) filter.status = query.status;
  const classes = await GradeClass.find(filter).sort({ level: 1 }).lean();
  return { classes };
};

export const createGradeClass = async (payload, actorId, auditCtx = {}) => {
  const code = String(payload.code).trim().toUpperCase();
  const exists = await GradeClass.exists({ code });
  if (exists) throw ApiError.conflict(`Class with code '${code}' already exists`);

  const safeData = pickAllowed(payload, ["name", "level", "description", "status"]);
  const gradeClass = await GradeClass.create({ ...safeData, code });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CLASS_CREATED",
    resourceType: "GradeClass",
    resourceId: gradeClass._id,
    after: { name: gradeClass.name, code: gradeClass.code, level: gradeClass.level },
  });

  return gradeClass.toObject();
};

export const updateGradeClass = async (classId, payload, actorId, auditCtx = {}) => {
  const safeUpdates = pickAllowed(payload, ["name", "level", "description", "status"]);
  const updated = await GradeClass.findByIdAndUpdate(
    classId,
    { $set: safeUpdates },
    { returnDocument: "after", runValidators: true }
  ).lean();
  if (!updated) throw ApiError.notFound("Class not found");

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CLASS_UPDATED",
    resourceType: "GradeClass",
    resourceId: updated._id,
    after: { name: updated.name, status: updated.status },
  });

  return updated;
};

// ---------------------------------------------------------------------------
// 3. ACADEMIC SESSIONS
// ---------------------------------------------------------------------------
export const listAcademicSessions = async (query = {}) => {
  const filter = {};
  if (query.status) filter.status = query.status;
  const sessions = await AcademicSession.find(filter)
    .sort({ isDefault: -1, startDate: -1 })
    .lean();
  return { sessions };
};

export const createAcademicSession = async (payload, actorId, auditCtx = {}) => {
  const code = String(payload.code).trim().toUpperCase();
  const exists = await AcademicSession.exists({ code });
  if (exists) throw ApiError.conflict(`Academic session '${code}' already exists`);

  if (new Date(payload.endDate) <= new Date(payload.startDate)) {
    throw ApiError.badRequest("Academic session endDate must be after startDate");
  }

  if (payload.isDefault) {
    await AcademicSession.updateMany({ isDefault: true }, { $set: { isDefault: false } });
  }

  const safeData = pickAllowed(payload, [
    "name",
    "startDate",
    "endDate",
    "status",
    "isDefault",
    "notes",
  ]);

  const session = await AcademicSession.create({
    ...safeData,
    code,
    createdBy: actorId || null,
  });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "ACADEMIC_SESSION_CREATED",
    resourceType: "AcademicSession",
    resourceId: session._id,
    after: { name: session.name, code: session.code, status: session.status },
  });

  return session.toObject();
};

export const updateAcademicSession = async (sessionId, payload, actorId, auditCtx = {}) => {
  const existing = await AcademicSession.findById(sessionId).lean();
  if (!existing) throw ApiError.notFound("Academic session not found");

  const nextStart = payload.startDate ? new Date(payload.startDate) : new Date(existing.startDate);
  const nextEnd = payload.endDate ? new Date(payload.endDate) : new Date(existing.endDate);
  if (nextEnd <= nextStart) {
    throw ApiError.badRequest("Academic session endDate must be after startDate");
  }

  if (payload.isDefault === true) {
    await AcademicSession.updateMany(
      { _id: { $ne: sessionId }, isDefault: true },
      { $set: { isDefault: false } }
    );
  }

  const safeUpdates = pickAllowed(payload, [
    "name",
    "startDate",
    "endDate",
    "status",
    "isDefault",
    "notes",
  ]);

  const updated = await AcademicSession.findByIdAndUpdate(
    sessionId,
    { $set: safeUpdates },
    { returnDocument: "after", runValidators: true }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "ACADEMIC_SESSION_UPDATED",
    resourceType: "AcademicSession",
    resourceId: updated._id,
    after: { name: updated.name, status: updated.status, isDefault: updated.isDefault },
  });

  return updated;
};

// ---------------------------------------------------------------------------
// 4. CURRICULUM VERSIONS (LIFECYCLE, CLONING, DIFFING, PUBLISHING)
// ---------------------------------------------------------------------------
export const listCurriculumVersions = async (query = {}, user = null) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
  const filter = {};

  if (query.boardId) filter.boardId = query.boardId;
  if (query.classId) filter.classId = query.classId;
  if (query.academicSessionId) filter.academicSessionId = query.academicSessionId;

  // Never expose DRAFT, UNDER_REVIEW, SUPERSEDED, or ARCHIVED versions to ordinary students
  if (!user || !isStaffRole(user.role)) {
    filter.status = CURRICULUM_VERSION_STATUSES.PUBLISHED;
  } else if (query.status) {
    filter.status = query.status;
  }

  const [versions, total] = await Promise.all([
    CurriculumVersion.find(filter)
      .populate("boardId", "name shortName code boardType status")
      .populate("classId", "name code level")
      .populate("academicSessionId", "name code startDate endDate status isDefault")
      .sort({ createdAt: -1, version: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CurriculumVersion.countDocuments(filter),
  ]);

  return { versions, meta: buildPaginationMeta({ page, limit, total }) };
};

export const getCurriculumVersionDetail = async (versionId, user = null) => {
  const version = await CurriculumVersion.findById(versionId)
    .populate("boardId", "name shortName code boardType status")
    .populate("classId", "name code level")
    .populate("academicSessionId", "name code startDate endDate status isDefault")
    .populate("previousVersionId", "version versionLabel status publishedAt")
    .lean();

  if (!version) throw ApiError.notFound("Curriculum version not found");

  const staff = Boolean(user && isStaffRole(user.role));
  if (!staff && version.status !== CURRICULUM_VERSION_STATUSES.PUBLISHED) {
    throw ApiError.forbidden("Unpublished curriculum version is not accessible");
  }

  const [subjects, chapters] = await Promise.all([
    CurriculumSubject.find({ curriculumVersionId: versionId, isActive: true })
      .populate("subjectId", "name code slug")
      .sort({ order: 1, name: 1 })
      .lean(),
    CurriculumChapter.find({ curriculumVersionId: versionId, isActive: true })
      .sort({ order: 1, title: 1 })
      .lean(),
  ]);

  const chaptersBySub = new Map();
  for (const ch of chapters) {
    const sid = ch.curriculumSubjectId.toString();
    if (!chaptersBySub.has(sid)) chaptersBySub.set(sid, []);
    chaptersBySub.get(sid).push(ch);
  }

  const tree = subjects.map((sub) => ({
    ...sub,
    chapters: chaptersBySub.get(sub._id.toString()) || [],
  }));

  const detail = { version, subjects: tree };
  if (staff) {
    detail.publishValidation = evaluateCurriculumPublishReadiness({
      version,
      subjectCount: subjects.length,
      chapterCount: chapters.length,
    });
  }

  return detail;
};

export const createCurriculumVersion = async (payload, actorId, auditCtx = {}) => {
  const [board, gradeClass, session] = await Promise.all([
    Board.findById(payload.boardId).lean(),
    GradeClass.findById(payload.classId).lean(),
    AcademicSession.findById(payload.academicSessionId).lean(),
  ]);

  if (!board) throw ApiError.notFound("Referenced board not found");
  if (!gradeClass) throw ApiError.notFound("Referenced class not found");
  if (!session) throw ApiError.notFound("Referenced academic session not found");

  const effectiveFrom = payload.effectiveFrom || session.startDate || null;
  const effectiveTo = payload.effectiveTo || session.endDate || null;
  if (effectiveFrom && effectiveTo && new Date(effectiveTo) <= new Date(effectiveFrom)) {
    throw ApiError.badRequest("Curriculum version effectiveTo must be after effectiveFrom");
  }

  const sourceReferences = sanitizeSourceReferences(payload.sourceReferences || []);

  // Auto-calculate next version if omitted
  let versionNum = payload.version;
  if (!versionNum) {
    const latest = await CurriculumVersion.findOne({
      boardId: payload.boardId,
      classId: payload.classId,
      academicSessionId: payload.academicSessionId,
    })
      .sort({ version: -1 })
      .select("version")
      .lean();
    versionNum = (latest?.version || 0) + 1;
  } else {
    const dup = await CurriculumVersion.exists({
      boardId: payload.boardId,
      classId: payload.classId,
      academicSessionId: payload.academicSessionId,
      version: versionNum,
    });
    if (dup) {
      throw ApiError.conflict(
        `Curriculum version v${versionNum} already exists for ${board.code} ${gradeClass.name} (${session.name})`
      );
    }
  }

  let previousVersion = null;
  if (payload.cloneFromVersionId) {
    previousVersion = await CurriculumVersion.findById(payload.cloneFromVersionId).lean();
    if (!previousVersion) {
      throw ApiError.notFound("Source curriculum version to clone from was not found");
    }
  } else if (payload.previousVersionId) {
    const prevExists = await CurriculumVersion.exists({ _id: payload.previousVersionId });
    if (!prevExists) {
      throw ApiError.notFound("Referenced previousVersionId not found");
    }
  }

  const created = await CurriculumVersion.create({
    boardId: payload.boardId,
    classId: payload.classId,
    academicSessionId: payload.academicSessionId,
    version: versionNum,
    versionLabel:
      payload.versionLabel ||
      `${board.shortName || board.code} ${gradeClass.name} (${session.name}) v${versionNum}`,
    effectiveFrom,
    effectiveTo,
    status: CURRICULUM_VERSION_STATUSES.DRAFT, // Never auto-publish on creation
    sourceReferences:
      sourceReferences.length > 0
        ? sourceReferences
        : previousVersion?.sourceReferences || [],
    changeSummary: payload.changeSummary || "",
    previousVersionId: previousVersion?._id || payload.previousVersionId || null,
    createdBy: actorId || null,
  });

  // Optionally clone subjects and chapters from a previous version into this draft
  let clonedSubjectsCount = 0;
  let clonedChaptersCount = 0;
  if (previousVersion) {
    const oldSubjects = await CurriculumSubject.find({
      curriculumVersionId: previousVersion._id,
      isActive: true,
    })
      .sort({ order: 1 })
      .lean();

    const oldChapters = await CurriculumChapter.find({
      curriculumVersionId: previousVersion._id,
      isActive: true,
    })
      .sort({ order: 1 })
      .lean();

    const subjectIdMap = new Map();
    for (const oldSub of oldSubjects) {
      const newSub = await CurriculumSubject.create({
        curriculumVersionId: created._id,
        subjectId: oldSub.subjectId || null,
        name: oldSub.name,
        code: oldSub.code,
        slug: oldSub.slug,
        category: oldSub.category,
        subjectGroup: oldSub.subjectGroup || "",
        order: oldSub.order || 0,
        maxMarks: oldSub.maxMarks ?? null,
        notes: oldSub.notes || "",
        isActive: true,
      });
      subjectIdMap.set(oldSub._id.toString(), newSub._id);
      clonedSubjectsCount += 1;
    }

    const chapterDocs = [];
    for (const oldCh of oldChapters) {
      const mappedSubId = subjectIdMap.get(oldCh.curriculumSubjectId.toString());
      if (!mappedSubId) continue;
      chapterDocs.push({
        curriculumVersionId: created._id,
        curriculumSubjectId: mappedSubId,
        legacyChapterId: oldCh.legacyChapterId || null,
        canonicalKey: oldCh.canonicalKey || oldCh.slug,
        title: oldCh.title,
        slug: oldCh.slug,
        chapterNumber: oldCh.chapterNumber || "",
        order: oldCh.order || 0,
        term: oldCh.term || null,
        marksWeightage: oldCh.marksWeightage ?? null,
        topics: oldCh.topics || [],
        notes: oldCh.notes || "",
        isActive: true,
      });
    }
    if (chapterDocs.length > 0) {
      await CurriculumChapter.insertMany(chapterDocs);
      clonedChaptersCount = chapterDocs.length;
    }
  }

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CURRICULUM_VERSION_CREATED",
    resourceType: "CurriculumVersion",
    resourceId: created._id,
    after: {
      board: board.code,
      class: gradeClass.code,
      session: session.code,
      version: created.version,
      clonedSubjectsCount,
      clonedChaptersCount,
    },
  });

  return {
    version: created.toObject(),
    clonedSubjectsCount,
    clonedChaptersCount,
  };
};

export const updateCurriculumVersion = async (versionId, payload, actorId, auditCtx = {}) => {
  const existing = await CurriculumVersion.findById(versionId).lean();
  if (!existing) throw ApiError.notFound("Curriculum version not found");

  // Never silently mutate a PUBLISHED, SUPERSEDED, or ARCHIVED curriculum
  if (!EDITABLE_VERSION_STATUSES.has(existing.status)) {
    throw ApiError.badRequest(
      `Cannot edit a ${existing.status} curriculum version. Create a new draft revision instead.`
    );
  }

  const safeUpdates = pickAllowed(payload, [
    "versionLabel",
    "effectiveFrom",
    "effectiveTo",
    "changeSummary",
  ]);
  if (payload.sourceReferences !== undefined) {
    safeUpdates.sourceReferences = sanitizeSourceReferences(payload.sourceReferences);
  }

  const nextFrom =
    safeUpdates.effectiveFrom !== undefined ? safeUpdates.effectiveFrom : existing.effectiveFrom;
  const nextTo =
    safeUpdates.effectiveTo !== undefined ? safeUpdates.effectiveTo : existing.effectiveTo;
  if (nextFrom && nextTo && new Date(nextTo) <= new Date(nextFrom)) {
    throw ApiError.badRequest("Curriculum version effectiveTo must be after effectiveFrom");
  }

  const updated = await CurriculumVersion.findByIdAndUpdate(
    versionId,
    { $set: safeUpdates },
    { returnDocument: "after", runValidators: true }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CURRICULUM_VERSION_UPDATED",
    resourceType: "CurriculumVersion",
    resourceId: updated._id,
    before: { versionLabel: existing.versionLabel, status: existing.status },
    after: { versionLabel: updated.versionLabel, status: updated.status },
  });

  return updated;
};

export const transitionCurriculumVersionStatus = async (
  versionId,
  targetStatus,
  { reviewNotes = "" } = {},
  actorId,
  auditCtx = {}
) => {
  const existing = await CurriculumVersion.findById(versionId);
  if (!existing) throw ApiError.notFound("Curriculum version not found");

  const from = existing.status;

  if (targetStatus === CURRICULUM_VERSION_STATUSES.UNDER_REVIEW) {
    if (from !== CURRICULUM_VERSION_STATUSES.DRAFT) {
      throw ApiError.badRequest(
        `Only DRAFT versions can be submitted for review (current: ${from})`
      );
    }
    existing.status = CURRICULUM_VERSION_STATUSES.UNDER_REVIEW;
    existing.reviewedBy = actorId || null;
    if (reviewNotes) existing.changeSummary = reviewNotes;
    await existing.save();
  } else if (targetStatus === CURRICULUM_VERSION_STATUSES.PUBLISHED) {
    if (
      from !== CURRICULUM_VERSION_STATUSES.DRAFT &&
      from !== CURRICULUM_VERSION_STATUSES.UNDER_REVIEW
    ) {
      throw ApiError.badRequest(
        `Only DRAFT or UNDER_REVIEW versions can be published (current: ${from})`
      );
    }

    // Enforce completeness and official source verification metadata before publication
    const [subjectCount, chapterCount] = await Promise.all([
      CurriculumSubject.countDocuments({ curriculumVersionId: existing._id, isActive: true }),
      CurriculumChapter.countDocuments({ curriculumVersionId: existing._id, isActive: true }),
    ]);

    const readiness = evaluateCurriculumPublishReadiness({
      version: existing,
      subjectCount,
      chapterCount,
    });
    if (!readiness.isReady) {
      throw ApiError.badRequest(
        `Curriculum version cannot be published: ${readiness.errors.join(" ")}`,
        readiness.errors
      );
    }

    // Preserve previous published version by marking it SUPERSEDED (never deleted)
    const previousPublished = await CurriculumVersion.findOne({
      boardId: existing.boardId,
      classId: existing.classId,
      academicSessionId: existing.academicSessionId,
      status: CURRICULUM_VERSION_STATUSES.PUBLISHED,
      _id: { $ne: existing._id },
    });

    if (previousPublished) {
      previousPublished.status = CURRICULUM_VERSION_STATUSES.SUPERSEDED;
      previousPublished.archivedAt = new Date();
      await previousPublished.save();
      if (!existing.previousVersionId) {
        existing.previousVersionId = previousPublished._id;
      }
    }

    existing.status = CURRICULUM_VERSION_STATUSES.PUBLISHED;
    existing.publishedAt = new Date();
    existing.approvedBy = actorId || null;
    if (reviewNotes) existing.changeSummary = reviewNotes;
    try {
      await existing.save();
    } catch (err) {
      if (err?.code === 11000) {
        throw ApiError.conflict(
          "Another curriculum version was concurrently published for this board, class, and session. Please refresh and retry."
        );
      }
      throw err;
    }
  } else if (targetStatus === CURRICULUM_VERSION_STATUSES.ARCHIVED) {
    if (from === CURRICULUM_VERSION_STATUSES.ARCHIVED) {
      throw ApiError.badRequest("Curriculum version is already archived");
    }
    existing.status = CURRICULUM_VERSION_STATUSES.ARCHIVED;
    existing.archivedAt = new Date();
    await existing.save();
  } else if (targetStatus === CURRICULUM_VERSION_STATUSES.DRAFT) {
    if (existing.publishedAt) {
      throw ApiError.badRequest(
        "A previously published curriculum version cannot be moved back to DRAFT. Clone a new draft revision instead."
      );
    }
    if (
      from !== CURRICULUM_VERSION_STATUSES.UNDER_REVIEW &&
      from !== CURRICULUM_VERSION_STATUSES.ARCHIVED
    ) {
      throw ApiError.badRequest(
        `Cannot move version from ${from} back to DRAFT. Clone a new draft instead.`
      );
    }
    existing.status = CURRICULUM_VERSION_STATUSES.DRAFT;
    existing.archivedAt = null;
    await existing.save();
  } else {
    throw ApiError.badRequest(`Unsupported status transition to ${targetStatus}`);
  }

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: `CURRICULUM_VERSION_${targetStatus}`,
    resourceType: "CurriculumVersion",
    resourceId: existing._id,
    before: { status: from },
    after: { status: existing.status, publishedAt: existing.publishedAt },
    metadata: { reviewNotes },
  });

  return existing.toObject();
};

/**
 * Compares two CurriculumVersions (baseVersionId -> targetVersionId) and reports:
 * added, removed, renamed, reordered, modified items, sourceChanges, and manual-review flags.
 */
export const compareCurriculumVersions = async (baseVersionId, targetVersionId) => {
  const [baseVersion, targetVersion] = await Promise.all([
    CurriculumVersion.findById(baseVersionId)
      .populate("boardId", "name code")
      .populate("classId", "name code")
      .populate("academicSessionId", "name code")
      .lean(),
    CurriculumVersion.findById(targetVersionId)
      .populate("boardId", "name code")
      .populate("classId", "name code")
      .populate("academicSessionId", "name code")
      .lean(),
  ]);

  if (!baseVersion) throw ApiError.notFound("Base curriculum version not found");
  if (!targetVersion) throw ApiError.notFound("Target curriculum version not found");

  const [baseSubjects, targetSubjects, baseChapters, targetChapters] = await Promise.all([
    CurriculumSubject.find({ curriculumVersionId: baseVersionId, isActive: true })
      .sort({ order: 1 })
      .lean(),
    CurriculumSubject.find({ curriculumVersionId: targetVersionId, isActive: true })
      .sort({ order: 1 })
      .lean(),
    CurriculumChapter.find({ curriculumVersionId: baseVersionId, isActive: true })
      .sort({ order: 1 })
      .lean(),
    CurriculumChapter.find({ curriculumVersionId: targetVersionId, isActive: true })
      .sort({ order: 1 })
      .lean(),
  ]);

  // Subject diff by code
  const baseSubByCode = new Map(baseSubjects.map((s) => [s.code, s]));
  const targetSubByCode = new Map(targetSubjects.map((s) => [s.code, s]));

  const subjectChanges = {
    added: [],
    removed: [],
    renamed: [],
    reordered: [],
    modified: [],
    needsManualReview: [],
  };

  for (const ts of targetSubjects) {
    const bs = baseSubByCode.get(ts.code);
    if (!bs) {
      subjectChanges.added.push({ code: ts.code, name: ts.name, category: ts.category });
    } else {
      if (bs.name !== ts.name) {
        subjectChanges.renamed.push({ code: ts.code, from: bs.name, to: ts.name });
      }
      if ((bs.order ?? 0) !== (ts.order ?? 0)) {
        subjectChanges.reordered.push({
          code: ts.code,
          name: ts.name,
          fromOrder: bs.order,
          toOrder: ts.order,
        });
      }
      if (
        bs.category !== ts.category ||
        bs.maxMarks !== ts.maxMarks ||
        bs.subjectGroup !== ts.subjectGroup
      ) {
        subjectChanges.modified.push({
          code: ts.code,
          name: ts.name,
          before: { category: bs.category, maxMarks: bs.maxMarks, subjectGroup: bs.subjectGroup },
          after: { category: ts.category, maxMarks: ts.maxMarks, subjectGroup: ts.subjectGroup },
        });
      }
    }
  }
  for (const bs of baseSubjects) {
    if (!targetSubByCode.has(bs.code)) {
      subjectChanges.removed.push({ code: bs.code, name: bs.name, category: bs.category });
    }
  }

  // Flag ambiguous subject code replacements for manual review rather than guessing renames
  if (subjectChanges.added.length > 0 && subjectChanges.removed.length > 0) {
    for (const a of subjectChanges.added) {
      subjectChanges.needsManualReview.push({
        addedCode: a.code,
        addedName: a.name,
        possibleReplacedSubjects: subjectChanges.removed.map((r) => ({
          code: r.code,
          name: r.name,
        })),
        reason:
          "Subject code added while another subject code was removed; verify manually if renamed or replaced.",
      });
    }
  }

  // Chapter diff keyed by (subjectCode :: canonicalKey || slug)
  const baseSubIdToCode = new Map(baseSubjects.map((s) => [s._id.toString(), s.code]));
  const targetSubIdToCode = new Map(targetSubjects.map((s) => [s._id.toString(), s.code]));

  const chapterKey = (ch, subMap) =>
    `${subMap.get(ch.curriculumSubjectId.toString()) || "UNKNOWN"}::${ch.canonicalKey || ch.slug}`;

  const baseChMap = new Map(baseChapters.map((c) => [chapterKey(c, baseSubIdToCode), c]));
  const targetChMap = new Map(targetChapters.map((c) => [chapterKey(c, targetSubIdToCode), c]));

  const chapterChanges = {
    added: [],
    removed: [],
    renamed: [],
    reordered: [],
    modified: [],
    needsManualReview: [],
  };

  for (const [key, tc] of targetChMap.entries()) {
    const bc = baseChMap.get(key);
    const subCode = targetSubIdToCode.get(tc.curriculumSubjectId.toString()) || "";
    if (!bc) {
      chapterChanges.added.push({
        subjectCode: subCode,
        title: tc.title,
        slug: tc.slug,
        order: tc.order,
      });
    } else {
      if (bc.title !== tc.title) {
        chapterChanges.renamed.push({
          subjectCode: subCode,
          slug: tc.slug,
          from: bc.title,
          to: tc.title,
        });
      }
      if ((bc.order ?? 0) !== (tc.order ?? 0)) {
        chapterChanges.reordered.push({
          subjectCode: subCode,
          title: tc.title,
          fromOrder: bc.order,
          toOrder: tc.order,
        });
      }
      const baseTopicList = bc.topics || [];
      const targetTopicList = tc.topics || [];
      const baseTopicMap = new Map(baseTopicList.map((t) => [t.slug, t]));
      const targetTopicMap = new Map(targetTopicList.map((t) => [t.slug, t]));
      const addedTopics = targetTopicList
        .filter((t) => !baseTopicMap.has(t.slug))
        .map((t) => t.title);
      const removedTopics = baseTopicList
        .filter((t) => !targetTopicMap.has(t.slug))
        .map((t) => t.title);
      const renamedTopics = targetTopicList
        .filter((t) => baseTopicMap.has(t.slug) && baseTopicMap.get(t.slug).title !== t.title)
        .map((t) => ({
          slug: t.slug,
          from: baseTopicMap.get(t.slug).title,
          to: t.title,
        }));
      const reorderedTopics = targetTopicList
        .filter(
          (t) =>
            baseTopicMap.has(t.slug) && (baseTopicMap.get(t.slug).order ?? 0) !== (t.order ?? 0)
        )
        .map((t) => ({
          title: t.title,
          fromOrder: baseTopicMap.get(t.slug).order,
          toOrder: t.order,
        }));

      if (
        bc.marksWeightage !== tc.marksWeightage ||
        bc.term !== tc.term ||
        bc.chapterNumber !== tc.chapterNumber ||
        addedTopics.length > 0 ||
        removedTopics.length > 0 ||
        renamedTopics.length > 0 ||
        reorderedTopics.length > 0
      ) {
        chapterChanges.modified.push({
          subjectCode: subCode,
          title: tc.title,
          before: {
            chapterNumber: bc.chapterNumber || "",
            term: bc.term,
            marksWeightage: bc.marksWeightage,
            topicCount: baseTopicList.length,
          },
          after: {
            chapterNumber: tc.chapterNumber || "",
            term: tc.term,
            marksWeightage: tc.marksWeightage,
            topicCount: targetTopicList.length,
          },
          topicChanges: {
            added: addedTopics,
            removed: removedTopics,
            renamed: renamedTopics,
            reordered: reorderedTopics,
          },
        });
      }
    }
  }
  for (const [key, bc] of baseChMap.entries()) {
    if (!targetChMap.has(key)) {
      const subCode = baseSubIdToCode.get(bc.curriculumSubjectId.toString()) || "";
      chapterChanges.removed.push({
        subjectCode: subCode,
        title: bc.title,
        slug: bc.slug,
        order: bc.order,
      });
    }
  }

  // Flag potential unlinked renames for manual review instead of guessing
  if (chapterChanges.added.length > 0 && chapterChanges.removed.length > 0) {
    const removedBySub = new Map();
    for (const r of chapterChanges.removed) {
      if (!removedBySub.has(r.subjectCode)) removedBySub.set(r.subjectCode, []);
      removedBySub.get(r.subjectCode).push(r);
    }
    for (const a of chapterChanges.added) {
      const removedCandidates = removedBySub.get(a.subjectCode) || [];
      if (removedCandidates.length > 0) {
        chapterChanges.needsManualReview.push({
          subjectCode: a.subjectCode,
          addedTitle: a.title,
          possibleReplacedTitles: removedCandidates.map((r) => r.title),
          reason:
            "Chapter added in same subject where another chapter was removed; verify manually if renamed or replaced.",
        });
      }
    }
  }

  const baseSources = (baseVersion.sourceReferences || []).map(
    (s) => `${s.title}|${s.url}|${s.documentCode || ""}|${s.verificationStatus || ""}`
  );
  const targetSources = (targetVersion.sourceReferences || []).map(
    (s) => `${s.title}|${s.url}|${s.documentCode || ""}|${s.verificationStatus || ""}`
  );
  const sourceChanged = baseSources.join("||") !== targetSources.join("||");

  return {
    baseVersion: {
      id: baseVersion._id,
      version: baseVersion.version,
      versionLabel: baseVersion.versionLabel,
      status: baseVersion.status,
    },
    targetVersion: {
      id: targetVersion._id,
      version: targetVersion.version,
      versionLabel: targetVersion.versionLabel,
      status: targetVersion.status,
    },
    summary: {
      subjectsAdded: subjectChanges.added.length,
      subjectsRemoved: subjectChanges.removed.length,
      subjectsRenamed: subjectChanges.renamed.length,
      subjectsReordered: subjectChanges.reordered.length,
      subjectsModified: subjectChanges.modified.length,
      subjectsNeedsManualReview: subjectChanges.needsManualReview.length,
      chaptersAdded: chapterChanges.added.length,
      chaptersRemoved: chapterChanges.removed.length,
      chaptersRenamed: chapterChanges.renamed.length,
      chaptersReordered: chapterChanges.reordered.length,
      chaptersModified: chapterChanges.modified.length,
      needsManualReview: chapterChanges.needsManualReview.length,
      sourceChanged,
    },
    subjectChanges,
    chapterChanges,
    sourceChanges: {
      changed: sourceChanged,
      before: baseVersion.sourceReferences || [],
      after: targetVersion.sourceReferences || [],
    },
  };
};

// ---------------------------------------------------------------------------
// 5. CURRICULUM SUBJECTS & CHAPTERS
// ---------------------------------------------------------------------------
export const listCurriculumSubjects = async (versionId, user = null) => {
  const version = await CurriculumVersion.findById(versionId).select("status").lean();
  if (!version) throw ApiError.notFound("Curriculum version not found");
  if (
    (!user || !isStaffRole(user.role)) &&
    version.status !== CURRICULUM_VERSION_STATUSES.PUBLISHED
  ) {
    throw ApiError.forbidden("Unpublished curriculum version is not accessible");
  }

  const subjects = await CurriculumSubject.find({
    curriculumVersionId: versionId,
    isActive: true,
  })
    .populate("subjectId", "name code slug")
    .sort({ order: 1, name: 1 })
    .lean();

  return { subjects };
};

export const createCurriculumSubject = async (versionId, payload, actorId, auditCtx = {}) => {
  const version = await CurriculumVersion.findById(versionId).lean();
  if (!version) throw ApiError.notFound("Curriculum version not found");

  if (!EDITABLE_VERSION_STATUSES.has(version.status)) {
    throw ApiError.badRequest(
      `Cannot add subjects to a ${version.status} curriculum version. Create a new draft revision.`
    );
  }

  if (payload.subjectId) {
    const canonicalExists = await Subject.exists({ _id: payload.subjectId });
    if (!canonicalExists) throw ApiError.notFound("Referenced canonical Subject not found");
  }

  const slug = slugify(payload.slug || payload.name);
  const code = String(payload.code).trim().toUpperCase();

  const dup = await CurriculumSubject.exists({ curriculumVersionId: versionId, slug });
  if (dup) {
    throw ApiError.conflict(`Subject '${payload.name}' already exists in this curriculum version`);
  }

  const safeData = pickAllowed(payload, [
    "subjectId",
    "name",
    "category",
    "subjectGroup",
    "order",
    "maxMarks",
    "notes",
  ]);

  const created = await CurriculumSubject.create({
    ...safeData,
    curriculumVersionId: versionId,
    slug,
    code,
    isActive: true,
  });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CURRICULUM_SUBJECT_CREATED",
    resourceType: "CurriculumSubject",
    resourceId: created._id,
    after: { curriculumVersionId: versionId, name: created.name, code: created.code },
  });

  return created.toObject();
};

export const listCurriculumChapters = async (versionId, query = {}, user = null) => {
  const version = await CurriculumVersion.findById(versionId).select("status").lean();
  if (!version) throw ApiError.notFound("Curriculum version not found");
  if (
    (!user || !isStaffRole(user.role)) &&
    version.status !== CURRICULUM_VERSION_STATUSES.PUBLISHED
  ) {
    throw ApiError.forbidden("Unpublished curriculum version is not accessible");
  }

  const filter = { curriculumVersionId: versionId, isActive: true };
  if (query.curriculumSubjectId) {
    const sub = await CurriculumSubject.findOne({
      _id: query.curriculumSubjectId,
      curriculumVersionId: versionId,
    })
      .select("_id")
      .lean();
    if (!sub) {
      throw ApiError.badRequest(
        "Selected subject does not belong to the specified curriculum version"
      );
    }
    filter.curriculumSubjectId = query.curriculumSubjectId;
  }

  const chapters = await CurriculumChapter.find(filter).sort({ order: 1, title: 1 }).lean();
  return { chapters };
};

export const createCurriculumChapter = async (versionId, payload, actorId, auditCtx = {}) => {
  const version = await CurriculumVersion.findById(versionId).lean();
  if (!version) throw ApiError.notFound("Curriculum version not found");

  if (!EDITABLE_VERSION_STATUSES.has(version.status)) {
    throw ApiError.badRequest(
      `Cannot add chapters to a ${version.status} curriculum version. Create a new draft revision.`
    );
  }

  const subject = await CurriculumSubject.findOne({
    _id: payload.curriculumSubjectId,
    curriculumVersionId: versionId,
  }).lean();
  if (!subject) {
    throw ApiError.badRequest(
      "Referenced curriculum subject does not belong to this curriculum version"
    );
  }

  if (payload.legacyChapterId) {
    const legacyExists = await Chapter.exists({ _id: payload.legacyChapterId });
    if (!legacyExists) throw ApiError.notFound("Referenced legacy Chapter not found");
  }

  const slug = slugify(payload.slug || payload.title);
  const dup = await CurriculumChapter.exists({
    curriculumVersionId: versionId,
    curriculumSubjectId: payload.curriculumSubjectId,
    slug,
  });
  if (dup) {
    throw ApiError.conflict(`Chapter '${payload.title}' already exists under this subject`);
  }

  const topics = (payload.topics || []).map((t, idx) => ({
    title: String(t.title || t).trim(),
    slug: slugify(t.slug || t.title || t),
    order: t.order ?? idx + 1,
    notes: t.notes || "",
  }));

  const created = await CurriculumChapter.create({
    curriculumVersionId: versionId,
    curriculumSubjectId: payload.curriculumSubjectId,
    legacyChapterId: payload.legacyChapterId || null,
    canonicalKey: slugify(payload.canonicalKey || slug),
    title: payload.title,
    slug,
    chapterNumber: payload.chapterNumber || "",
    order: payload.order ?? 0,
    term: payload.term || null,
    marksWeightage: payload.marksWeightage ?? null,
    topics,
    notes: payload.notes || "",
    isActive: true,
  });

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CURRICULUM_CHAPTER_CREATED",
    resourceType: "CurriculumChapter",
    resourceId: created._id,
    after: {
      curriculumVersionId: versionId,
      curriculumSubjectId: payload.curriculumSubjectId,
      title: created.title,
    },
  });

  return created.toObject();
};

export const updateCurriculumChapter = async (chapterId, payload, actorId, auditCtx = {}) => {
  const existing = await CurriculumChapter.findById(chapterId).lean();
  if (!existing) throw ApiError.notFound("Curriculum chapter not found");

  const version = await CurriculumVersion.findById(existing.curriculumVersionId).lean();
  if (!version || !EDITABLE_VERSION_STATUSES.has(version.status)) {
    throw ApiError.badRequest(
      "Cannot edit chapters of a published or archived curriculum version. Create a new draft revision."
    );
  }

  const next = pickAllowed(payload, [
    "title",
    "chapterNumber",
    "order",
    "term",
    "marksWeightage",
    "notes",
    "isActive",
  ]);
  if (Array.isArray(payload.topics)) {
    next.topics = payload.topics.map((t, idx) => ({
      title: String(t.title || t).trim(),
      slug: slugify(t.slug || t.title || t),
      order: t.order ?? idx + 1,
      notes: t.notes || "",
    }));
  }

  const updated = await CurriculumChapter.findByIdAndUpdate(
    chapterId,
    { $set: next },
    { returnDocument: "after", runValidators: true }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    actorId,
    action: "CURRICULUM_CHAPTER_UPDATED",
    resourceType: "CurriculumChapter",
    resourceId: updated._id,
    after: { title: updated.title, order: updated.order },
  });

  return updated;
};

/**
 * Student-facing helper: resolves active Boards, Classes, Sessions, and PUBLISHED CurriculumVersions
 * in a single lightweight payload (zero draft leakage, minimal round-trips on mobile).
 */
export const getStudentCurriculumCatalog = async () => {
  const [boards, classes, sessions, publishedVersions] = await Promise.all([
    Board.find({ status: BOARD_STATUSES.ACTIVE }).sort({ name: 1 }).lean(),
    GradeClass.find({ status: BOARD_STATUSES.ACTIVE }).sort({ level: 1 }).lean(),
    AcademicSession.find({
      status: { $in: [ACADEMIC_SESSION_STATUSES.ACTIVE, ACADEMIC_SESSION_STATUSES.UPCOMING] },
    })
      .sort({ isDefault: -1, startDate: -1 })
      .lean(),
    CurriculumVersion.find({ status: CURRICULUM_VERSION_STATUSES.PUBLISHED })
      .populate("boardId", "name shortName code boardType")
      .populate("classId", "name code level")
      .populate("academicSessionId", "name code isDefault status")
      .sort({ publishedAt: -1 })
      .lean(),
  ]);

  return {
    boards,
    classes,
    sessions,
    publishedVersions,
  };
};

export { isAdminRole, isStaffRole };
