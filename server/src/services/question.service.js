import mongoose from "mongoose";
import {
  Question,
  AcademicQuestion,
  NonAcademicQuestion,
} from "../models/question.model.js";
import { Subject } from "../models/subject.model.js";
import { Chapter } from "../models/chapter.model.js";
import { Exam } from "../models/exam.model.js";
import { CurriculumVersion } from "../models/curriculum-version.model.js";
import { QuestionCurriculumMapping } from "../models/question-curriculum-mapping.model.js";
import { QuestionExamMapping } from "../models/question-exam-mapping.model.js";
import {
  CURRICULUM_VERSION_STATUSES,
  MAPPING_STATUSES,
  VERIFICATION_STATUSES,
} from "../constants/curriculum.constants.js";
import { Passage } from "../models/passage.model.js";
import { BulkIdempotency } from "../models/bulk-idempotency.model.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
} from "../constants/question.constants.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { getAppSettings } from "../models/app-setting.model.js";
import { notifyUser } from "./notification.service.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/sanitize.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  computeQuestionContentHash,
  computeOptionsSignature,
  computePhashDistance,
  PHASH_SIMILARITY_THRESHOLD,
  computeTokenSimilarity,
  normalizeMathAndText,
  normalizeNumericConfig,
  validateQuestionLogic,
} from "../utils/question-rules.js";
import {
  extractAssetPublicIds,
  cleanupReplacedAssets,
  destroyAssetsByPublicIds,
  filterUnreferencedPublicIds,
} from "./cloudinary.service.js";
import { syncPassageQuestionCount } from "./passage.service.js";
import { createQuestionBodySchema } from "../validators/question.validator.js";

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

const extractAssetPhashes = (doc = {}) => {
  const phashes = [];
  const pushFrom = (c) => {
    if (!c || !Array.isArray(c.assets)) return;
    for (const a of c.assets) {
      if (a?.phash && typeof a.phash === "string") {
        phashes.push(a.phash.trim().toLowerCase());
      }
    }
  };
  pushFrom(doc.content);
  if (Array.isArray(doc.options)) {
    for (const o of doc.options) pushFrom(o?.content);
  }
  return [...new Set(phashes)];
};

const findMinPhashDistance = (phashesA = [], phashesB = []) => {
  let minDist = Infinity;
  for (const a of phashesA) {
    for (const b of phashesB) {
      const d = computePhashDistance(a, b);
      if (d < minDist) minDist = d;
    }
  }
  return minDist;
};

const OCR_TEXT_SIMILARITY_THRESHOLD = 0.75;

const extractAssetOcrText = (payload = {}) => {
  const parts = [];
  for (const a of payload?.content?.assets || []) {
    if (a?.ocrText && String(a.ocrText).trim()) parts.push(String(a.ocrText).trim());
  }
  for (const opt of payload?.options || []) {
    for (const a of opt?.content?.assets || []) {
      if (a?.ocrText && String(a.ocrText).trim()) parts.push(String(a.ocrText).trim());
    }
  }
  return parts.join(" ").trim();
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

  const possibleImageDuplicates = [];
  if (!existing) {
    const incomingPhashes = extractAssetPhashes(payload);
    if (incomingPhashes.length > 0) {
      const candidates = await Question.find({
        domain: payload.domain,
        $or: [
          { "content.assets.phash": { $nin: [null, ""] } },
          { "options.content.assets.phash": { $nin: [null, ""] } },
        ],
      })
        .sort({ createdAt: -1 })
        .limit(300)
        .select("_id domain type language status content.text content.assets.phash options.content.assets.phash createdAt")
        .lean();

      for (const cand of candidates) {
        const candPhashes = extractAssetPhashes(cand);
        const dist = findMinPhashDistance(incomingPhashes, candPhashes);
        if (dist <= PHASH_SIMILARITY_THRESHOLD) {
          possibleImageDuplicates.push({
            questionId: cand._id.toString(),
            matchType: "IMAGE_PHASH",
            phashDistance: dist,
            similarity: Math.round(((64 - dist) / 64) * 100),
            preview: String(cand.content?.text || "").slice(0, 110) || "(Image-based question)",
            reason: "Possible duplicate image (similar perceptual hash; review manually)",
          });
        }
      }
    }

    // Bug #12(c): Flag-only image-vs-text OCR duplicate check (never auto-blocks)
    const seenPossibleIds = new Set(possibleImageDuplicates.map((d) => d.questionId));
    const incomingOcrText = extractAssetOcrText(payload);
    const incomingText = String(payload?.content?.text || "").trim();

    if (incomingOcrText.length >= 15) {
      const textCandidates = await Question.find({
        domain: payload.domain,
        "content.text": { $nin: [null, ""] },
      })
        .sort({ createdAt: -1 })
        .limit(300)
        .select("_id content.text")
        .lean();

      for (const cand of textCandidates) {
        const cid = cand._id.toString();
        if (seenPossibleIds.has(cid)) continue;
        const sim = computeTokenSimilarity(incomingOcrText, cand.content?.text || "");
        if (sim >= OCR_TEXT_SIMILARITY_THRESHOLD) {
          seenPossibleIds.add(cid);
          possibleImageDuplicates.push({
            questionId: cid,
            matchType: "IMAGE_TEXT_OCR",
            similarity: Math.round(sim * 100),
            preview: String(cand.content?.text || "").slice(0, 110),
            reason: "Possible duplicate (image OCR text matches existing text question; review manually)",
          });
        }
      }
    }

    if (incomingText.length >= 15) {
      const ocrCandidates = await Question.find({
        domain: payload.domain,
        $or: [
          { "content.assets.ocrText": { $nin: [null, ""] } },
          { "options.content.assets.ocrText": { $nin: [null, ""] } },
        ],
      })
        .sort({ createdAt: -1 })
        .limit(300)
        .select("_id content.text content.assets.ocrText options.content.assets.ocrText")
        .lean();

      for (const cand of ocrCandidates) {
        const cid = cand._id.toString();
        if (seenPossibleIds.has(cid)) continue;
        const candOcr = extractAssetOcrText(cand);
        if (candOcr.length < 15) continue;
        const sim = computeTokenSimilarity(incomingText, candOcr);
        if (sim >= OCR_TEXT_SIMILARITY_THRESHOLD) {
          seenPossibleIds.add(cid);
          possibleImageDuplicates.push({
            questionId: cid,
            matchType: "IMAGE_TEXT_OCR",
            similarity: Math.round(sim * 100),
            preview: String(cand.content?.text || candOcr).slice(0, 110) || "(Image-based question)",
            reason: "Possible duplicate (text matches existing image question OCR text; review manually)",
          });
        }
      }
    }
  }

  return {
    isDuplicate: Boolean(existing),
    possibleDuplicate: possibleImageDuplicates.length > 0,
    possibleImageDuplicates,
    contentHash,
    existingQuestion: existing || null,
  };
};

/**
 * Bulk Code Import-এর আগে একসাথে ৫০-২০০টা প্রশ্নের ডুপ্লিকেট চেক করে:
 * 1) EXACT_DB (হুবহু LaTeX-নরমালাইজড হ্যাশ মিলে গেলে)
 * 2) EXACT_BATCH (একই ফাইলের ভেতরে ডুপ্লিকেট থাকলে)
 * 3) PYQ_OPTION_MATCH (একই PYQ exam+year + একই অপশন সেট — ছবি-বনাম-টেক্সট ডুপ্লিকেট ধরে!)
 * 4) NEAR_DB / NEAR_BATCH (একই সাবজেক্ট/চ্যাপ্টার বা ফাইলের ভেতরে >= 80% টোকেন সাদৃশ্য)
 */
export const bulkCheckDuplicateQuestions = async ({ subjectId, chapterId, items = [] } = {}) => {
  if (!Array.isArray(items) || items.length === 0) {
    return { results: [], summary: { total: 0, unique: 0, exact: 0, near: 0 } };
  }

  const capped = items.slice(0, 200);
  const prepared = capped.map((item, idx) => {
    const contentHash = computeQuestionContentHash({
      domain: item.domain || "ACADEMIC",
      type: item.type || "SINGLE_CORRECT",
      language: item.language || "EN",
      content: item.content || {},
      options: item.options || [],
    });
    const optionSig = computeOptionsSignature(item.options || []);
    const pyqKey =
      item.source?.isPyq && item.source?.year
        ? `${String(item.source.examCode || "").toUpperCase()}|${item.source.year}`
        : "";
    return {
      index: item.index ?? idx,
      contentHash,
      optionSig,
      pyqKey,
      text: item.content?.text || "",
      normText: normalizeMathAndText(item.content?.text || ""),
      hasImage: Boolean(item.content?.assets?.length > 0 || item.hasDiagram),
      phashes: extractAssetPhashes(item),
      ocrText: extractAssetOcrText(item),
    };
  });

  // 1) Exact hash lookup in DB
  const hashes = [...new Set(prepared.map((p) => p.contentHash))];
  const exactDbDocs = await Question.find({ contentHash: { $in: hashes } })
    .select("_id contentHash content.text status source")
    .lean();
  const exactDbMap = new Map(exactDbDocs.map((d) => [d.contentHash, d]));

  // 2) Candidate pool in same subject/chapter (or recent 400) for fuzzy + image-vs-text PYQ match
  const poolFilter = {};
  if (subjectId && mongoose.Types.ObjectId.isValid(subjectId)) poolFilter.subjectId = subjectId;
  if (chapterId && mongoose.Types.ObjectId.isValid(chapterId)) poolFilter.chapterId = chapterId;

  const PoolModel = poolFilter.subjectId || poolFilter.chapterId ? AcademicQuestion : Question;
  const dbPool = await PoolModel.find(poolFilter)
    .setOptions({ strictQuery: false, strictPopulate: false })
    .sort({ createdAt: -1 })
    .limit(400)
    .select("_id content.text content.assets.phash content.assets.ocrText options source status")
    .lean();

  const dbPoolPrepared = dbPool.map((doc) => ({
    id: doc._id.toString(),
    text: doc.content?.text || "",
    phashes: extractAssetPhashes(doc),
    ocrText: extractAssetOcrText(doc),
    optionSig: computeOptionsSignature(doc.options || []),
    pyqKey:
      doc.source?.isPyq && doc.source?.year
        ? `${String(doc.source.examCode || "").toUpperCase()}|${doc.source.year}`
        : "",
  }));

  const seenHashes = new Map();
  const seenItems = [];
  const results = [];

  for (const item of prepared) {
    let status = "UNIQUE";
    let similarity = 0;
    let matchedQuestionId = null;
    let matchedPreview = "";
    let reason = "";

    const dbExact = exactDbMap.get(item.contentHash);
    if (dbExact) {
      status = "EXACT_DB";
      similarity = 100;
      matchedQuestionId = dbExact._id.toString();
      matchedPreview = String(dbExact.content?.text || "").slice(0, 110);
      reason = "Identical question already exists in database";
    } else if (seenHashes.has(item.contentHash)) {
      status = "EXACT_BATCH";
      similarity = 100;
      reason = `Duplicate of item #${seenHashes.get(item.contentHash) + 1} in this file`;
    } else {
      // Check DB pool for PYQ + options match (catches image-only vs text-only duplicate!) or >=80% fuzzy match
      let bestMatch = null;
      for (const dbDoc of dbPoolPrepared) {
        if (item.pyqKey && dbDoc.pyqKey === item.pyqKey && item.optionSig && dbDoc.optionSig === item.optionSig) {
          bestMatch = {
            status: "PYQ_MATCH",
            similarity: 95,
            id: dbDoc.id,
            preview: dbDoc.text.slice(0, 110) || "(Image-based question)",
            reason: `Same PYQ (${item.pyqKey.replace("|", " ")}) & identical options already in DB`,
          };
          break;
        }
        if (item.normText.length >= 16 && dbDoc.text) {
          const sim = computeTokenSimilarity(item.text, dbDoc.text);
          if (sim >= 0.8 && (!bestMatch || sim * 100 > bestMatch.similarity)) {
            bestMatch = {
              status: "NEAR_DB",
              similarity: Math.round(sim * 100),
              id: dbDoc.id,
              preview: dbDoc.text.slice(0, 110),
              reason: `${Math.round(sim * 100)}% similar to an existing question in DB`,
            };
          }
        }
        if (item.phashes.length > 0 && dbDoc.phashes.length > 0) {
          const dist = findMinPhashDistance(item.phashes, dbDoc.phashes);
          if (dist <= PHASH_SIMILARITY_THRESHOLD) {
            const simPct = Math.round(((64 - dist) / 64) * 100);
            if (!bestMatch || simPct > bestMatch.similarity) {
              bestMatch = {
                status: "POSSIBLE_IMAGE_DUPLICATE",
                similarity: simPct,
                id: dbDoc.id,
                preview: dbDoc.text.slice(0, 110) || "(Image-based question)",
                reason: `Possible duplicate image (${simPct}% perceptual similarity; review manually)`,
              };
            }
          }
        }
        if (item.ocrText.length >= 15 && dbDoc.text.length >= 15) {
          const ocrSim = computeTokenSimilarity(item.ocrText, dbDoc.text);
          if (ocrSim >= OCR_TEXT_SIMILARITY_THRESHOLD) {
            const simPct = Math.round(ocrSim * 100);
            if (!bestMatch || simPct > bestMatch.similarity) {
              bestMatch = {
                status: "POSSIBLE_IMAGE_TEXT_DUPLICATE",
                similarity: simPct,
                id: dbDoc.id,
                preview: dbDoc.text.slice(0, 110),
                reason: `Possible duplicate (${simPct}% image OCR text match; review manually)`,
              };
            }
          }
        }
        if (item.text.length >= 15 && dbDoc.ocrText.length >= 15) {
          const ocrSim = computeTokenSimilarity(item.text, dbDoc.ocrText);
          if (ocrSim >= OCR_TEXT_SIMILARITY_THRESHOLD) {
            const simPct = Math.round(ocrSim * 100);
            if (!bestMatch || simPct > bestMatch.similarity) {
              bestMatch = {
                status: "POSSIBLE_IMAGE_TEXT_DUPLICATE",
                similarity: simPct,
                id: dbDoc.id,
                preview: (dbDoc.text || dbDoc.ocrText).slice(0, 110),
                reason: `Possible duplicate (${simPct}% match with existing image OCR text; review manually)`,
              };
            }
          }
        }
      }

      if (bestMatch) {
        status = bestMatch.status;
        similarity = bestMatch.similarity;
        matchedQuestionId = bestMatch.id;
        matchedPreview = bestMatch.preview;
        reason = bestMatch.reason;
      } else if (item.normText.length >= 16) {
        // Check intra-batch near-duplicate
        for (const prev of seenItems) {
          const sim = computeTokenSimilarity(item.text, prev.text);
          if (sim >= 0.84) {
            status = "NEAR_BATCH";
            similarity = Math.round(sim * 100);
            reason = `${Math.round(sim * 100)}% similar to item #${prev.index + 1} in this file`;
            break;
          }
        }
      }
    }

    if (!seenHashes.has(item.contentHash)) {
      seenHashes.set(item.contentHash, item.index);
    }
    seenItems.push(item);

    results.push({
      index: item.index,
      status,
      isDuplicate: status !== "UNIQUE",
      similarity,
      matchedQuestionId,
      matchedPreview,
      reason,
      contentHash: item.contentHash,
    });
  }

  const exact = results.filter((r) => r.status === "EXACT_DB" || r.status === "EXACT_BATCH" || r.status === "PYQ_MATCH").length;
  const near = results.filter(
    (r) =>
      r.status === "NEAR_DB" ||
      r.status === "NEAR_BATCH" ||
      r.status === "POSSIBLE_IMAGE_DUPLICATE"
  ).length;

  return {
    results,
    summary: {
      total: results.length,
      unique: results.length - exact - near,
      exact,
      near,
    },
  };
};

const toObjectId = (val) =>
  val && mongoose.Types.ObjectId.isValid(val) ? new mongoose.Types.ObjectId(val) : null;

export const listQuestions = async (query = {}, { isPrivileged = false } = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const baseScope = isPrivileged ? {} : { status: QUESTION_STATUSES.APPROVED };
  const filter = { ...baseScope };

  if (isPrivileged && query.status) {
    filter.status = query.status;
  }

  if (query.domain) filter.domain = query.domain;
  if (query.type) filter.type = query.type;
  if (query.difficulty) filter.difficulty = query.difficulty;
  if (query.nature) filter.nature = query.nature;
  if (query.language) filter.language = query.language;
  if (query.translationGroupId) filter.translationGroupId = query.translationGroupId;

  const passageOid = toObjectId(query.passageId);
  if (passageOid) filter.passageId = passageOid;

  const subjectOid = toObjectId(query.subjectId);
  if (subjectOid) filter.subjectId = subjectOid;

  const chapterOid = toObjectId(query.chapterId);
  if (chapterOid) filter.chapterId = chapterOid;

  if (query.topicSlug && query.topicSlug !== "__unsorted__") {
    filter.topicSlug = query.topicSlug;
  }

  const examOid = toObjectId(query.examId);
  const boardOid = toObjectId(query.boardId);
  if (boardOid) filter["academic.boardIds"] = boardOid;

  const curriculumVersionOid = toObjectId(query.curriculumVersionId);
  const curriculumSubjectOid = toObjectId(query.curriculumSubjectId);
  const curriculumChapterOid = toObjectId(query.curriculumChapterId);
  if (curriculumVersionOid || curriculumSubjectOid || curriculumChapterOid) {
    const mapFilter = { mappingStatus: MAPPING_STATUSES.ACTIVE };
    let blockedByUnpublishedVersion = false;

    if (!isPrivileged) {
      mapFilter.verificationStatus = VERIFICATION_STATUSES.VERIFIED;
      if (curriculumVersionOid) {
        const isPublished = await CurriculumVersion.exists({
          _id: curriculumVersionOid,
          status: CURRICULUM_VERSION_STATUSES.PUBLISHED,
        });
        if (!isPublished) {
          blockedByUnpublishedVersion = true;
        } else {
          mapFilter.curriculumVersionId = curriculumVersionOid;
        }
      } else {
        const publishedVersionIds = await CurriculumVersion.distinct("_id", {
          status: CURRICULUM_VERSION_STATUSES.PUBLISHED,
        });
        mapFilter.curriculumVersionId = { $in: publishedVersionIds };
      }
    } else if (curriculumVersionOid) {
      mapFilter.curriculumVersionId = curriculumVersionOid;
    }

    if (curriculumSubjectOid) mapFilter.curriculumSubjectId = curriculumSubjectOid;
    if (curriculumChapterOid) mapFilter.curriculumChapterId = curriculumChapterOid;

    const mappedIds = blockedByUnpublishedVersion
      ? []
      : await QuestionCurriculumMapping.distinct("questionId", mapFilter);
    filter._id = { $in: mappedIds };
  }

  const extraAndConditions = [];
  if (examOid && query.examRole) {
    const examMapFilter = {
      examId: examOid,
      role: query.examRole,
      status: MAPPING_STATUSES.ACTIVE,
    };
    if (!isPrivileged) {
      examMapFilter.verificationStatus = VERIFICATION_STATUSES.VERIFIED;
    }
    const roleMappedIds = await QuestionExamMapping.distinct("questionId", examMapFilter);
    filter._id = filter._id
      ? { $in: filter._id.$in.filter((id) => roleMappedIds.some((r) => r.equals(id))) }
      : { $in: roleMappedIds };
  } else if (examOid) {
    const examMappings = await QuestionExamMapping.find({ examId: examOid })
      .select("questionId status verificationStatus")
      .lean();
    const mappedSet = new Set();
    const eligibleSet = new Set();
    for (const m of examMappings) {
      const qid = m.questionId.toString();
      mappedSet.add(qid);
      const isEligible = isPrivileged
        ? m.status === MAPPING_STATUSES.ACTIVE
        : m.status === MAPPING_STATUSES.ACTIVE &&
          m.verificationStatus === VERIFICATION_STATUSES.VERIFIED;
      if (isEligible) eligibleSet.add(qid);
    }
    const eligibleIds = [...eligibleSet].map((id) => new mongoose.Types.ObjectId(id));
    const excludedIds = [...mappedSet]
      .filter((id) => !eligibleSet.has(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const examOr = [{ "academic.examIds": examOid }];
    if (eligibleIds.length > 0) examOr.push({ _id: { $in: eligibleIds } });
    extraAndConditions.push({ $or: examOr });
    if (excludedIds.length > 0) {
      extraAndConditions.push({ _id: { $nin: excludedIds } });
    }
  }

  if (query.classLevel) filter["academic.classLevels"] = query.classLevel;
  if (query.term) filter["academic.term"] = query.term;
  if (query.categorySlug) filter.categorySlug = query.categorySlug;
  if (query.tag) filter.tags = query.tag;

  const andConditions = [...extraAndConditions];
  if (query.topicSlug === "__unsorted__") {
    andConditions.push({
      $or: [
        { topicSlug: null },
        { topicSlug: "" },
        { topicSlug: { $exists: false } },
      ],
    });
  }

  // PYQ ফিল্টারিং (isPyq, examCode alias-safe, year)
  if (query.isPyq === true) {
    andConditions.push({
      $or: [
        { "source.isPyq": true },
        { "source.year": { $ne: null } },
        { "source.examCode": { $nin: [null, ""] } },
      ],
    });
  } else if (query.isPyq === false) {
    filter["source.isPyq"] = false;
  }

  if (query.examCode) {
    const normCode = String(query.examCode).trim().toUpperCase();
    const EXAM_CODE_ALIASES = {
      JEE_MAIN: ["JEE_MAIN", "JEE MAIN", "JEE-MAIN", "JEEMAIN"],
      JEE_ADV: ["JEE_ADV", "JEE ADV", "JEE-ADV", "JEE_ADVANCED", "JEE ADVANCED", "JEE-ADVANCED", "IIT_JEE", "IIT-JEE", "IIT JEE"],
      NEET_UG: ["NEET_UG", "NEET UG", "NEET-UG", "NEET"],
      WBJEE: ["WBJEE"],
      WBCHSE_11: ["WBCHSE_11", "WBCHSE 11", "WBCHSE-11"],
      WBCHSE_12: ["WBCHSE_12", "WBCHSE 12", "WBCHSE-12"],
      CBSE_12: ["CBSE_12", "CBSE 12", "CBSE-12"],
    };
    const aliases = EXAM_CODE_ALIASES[normCode] || [
      normCode,
      normCode.replace(/_/g, " "),
      normCode.replace(/_/g, "-"),
    ];
    andConditions.push({
      "source.examCode": {
        $in: aliases.map((a) => new RegExp(`^${escapeRegex(a)}$`, "i")),
      },
    });
  }

  if (query.pyqYear) {
    filter["source.year"] = Number(query.pyqYear);
  } else if (query.minYear || query.maxYear) {
    filter["source.year"] = {};
    if (query.minYear) filter["source.year"].$gte = Number(query.minYear);
    if (query.maxYear) filter["source.year"].$lte = Number(query.maxYear);
  }

  if (query.search) {
    const trimmedSearch = String(query.search).trim();
    const regex = new RegExp(escapeRegex(trimmedSearch), "i");
    const searchOr = [
      { "content.text": regex },
      { tags: regex },
      { topicSlug: regex },
      { "source.examCode": regex },
      { "source.shift": regex },
      { "source.reference": regex },
    ];
    if (/^(19|20)\d{2}$/.test(trimmedSearch)) {
      searchOr.push({ "source.year": Number(trimmedSearch) });
    }
    andConditions.push({ $or: searchOr });
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  const includeAnswer = Boolean(isPrivileged && query.includeAnswer === true);
  const hasActiveFilters =
    andConditions.length > 0 ||
    Object.keys(filter).filter((k) => k !== "$and").length > Object.keys(baseScope).length;

  const hasAcademicFilter = Boolean(
    subjectOid ||
      chapterOid ||
      examOid ||
      boardOid ||
      query.classLevel ||
      query.term ||
      typeof query.isPyq === "boolean" ||
      query.examCode ||
      query.pyqYear ||
      query.minYear ||
      query.maxYear
  );
  const hasNonAcademicFilter = Boolean(query.categorySlug);

  const TargetModel =
    query.domain === QUESTION_DOMAINS.ACADEMIC || hasAcademicFilter
      ? AcademicQuestion
      : query.domain === QUESTION_DOMAINS.NON_ACADEMIC || hasNonAcademicFilter
        ? NonAcademicQuestion
        : Question;

  // Mongoose sets strictQuery: true globally; querying the base Question model
  // strips discriminator paths (source.isPyq, source.year, source.examCode,
  // subjectId, chapterId, academic.*). Use the matching discriminator model AND
  // strictQuery: false so every filter and countDocuments() runs accurately.
  const safeLimit = Math.min(limit, 100);
  let itemsQuery = TargetModel.find(filter)
    .setOptions({ strictQuery: false })
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(safeLimit)
    .populate({ path: "subjectId", select: "name slug code", strictPopulate: false })
    .populate({ path: "chapterId", select: "title slug term", strictPopulate: false })
    .populate({ path: "passageId", select: "title language difficulty", strictPopulate: false })
    .populate({ path: "academic.examIds", select: "name code category", strictPopulate: false })
    .populate({ path: "academic.boardIds", select: "name code category", strictPopulate: false });

  if (includeAnswer) {
    itemsQuery = itemsQuery.select("+answer +solution");
  }

  const [items, filteredTotal, totalInBank] = await Promise.all([
    itemsQuery.lean(),
    TargetModel.countDocuments(filter).setOptions({ strictQuery: false }),
    !hasActiveFilters ? Promise.resolve(null) : Question.countDocuments(baseScope),
  ]);

  const resolvedTotalInBank = totalInBank === null ? filteredTotal : totalInBank;

  return {
    items,
    meta: {
      ...buildPaginationMeta({ page, limit: safeLimit, total: filteredTotal }),
      filteredTotal,
      totalInBank: resolvedTotalInBank,
      hasActiveFilters,
    },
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

  // Unified role-aware status rules on create:
  // - Non-admin (TEACHER): only DRAFT or PENDING_REVIEW (APPROVED downgrades to PENDING_REVIEW; ARCHIVED/REJECTED forbidden)
  // - ADMIN: APPROVED requires settings.allowSelfApprove (otherwise PENDING_REVIEW)
  // - SUPER_ADMIN: allowed to set any valid status
  const normActorRole = normalizeRole(actorRole || auditCtx.actorRole);
  let resolvedStatus = QUESTION_STATUSES.DRAFT;
  if (payload.status) {
    if (!isAdminRole(normActorRole)) {
      if (
        payload.status === QUESTION_STATUSES.ARCHIVED ||
        payload.status === QUESTION_STATUSES.REJECTED
      ) {
        throw ApiError.forbidden(
          `Role "${normActorRole}" cannot create a question with status "${payload.status}"`
        );
      }
      resolvedStatus =
        payload.status === QUESTION_STATUSES.APPROVED
          ? QUESTION_STATUSES.PENDING_REVIEW
          : payload.status;
    } else if (
      payload.status === QUESTION_STATUSES.APPROVED &&
      normActorRole === ROLES.ADMIN
    ) {
      const settings = await getAppSettings();
      resolvedStatus = settings.allowSelfApprove
        ? QUESTION_STATUSES.APPROVED
        : QUESTION_STATUSES.PENDING_REVIEW;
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

export const updateQuestion = async (id, payload, auditCtx = {}, actor = null) => {
  const question = await Question.findById(id).select("+answer +solution");
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  const actorRole = normalizeRole(actor?.role || auditCtx.actorRole);
  const actorId = String(actor?.id || auditCtx.actorId || "");
  if (actorRole === ROLES.TEACHER) {
    if (!question.createdBy || question.createdBy.toString() !== actorId) {
      throw ApiError.forbidden("Teachers can only edit their own questions");
    }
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
  const previousSnapshot = {
    version: question.version || 1,
    editedAt: new Date(),
    editedBy: auditCtx.actorId || actor?.id || null,
    status: question.status,
    difficulty: question.difficulty,
    text: String(question.content?.text || "").slice(0, 600),
    reviewNotes: question.reviewNotes || "",
  };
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

  // B2: Unified role-aware status updates on edit
  if (payload.status) {
    if (!isAdminRole(actorRole)) {
      if (
        payload.status === QUESTION_STATUSES.ARCHIVED ||
        payload.status === QUESTION_STATUSES.REJECTED
      ) {
        throw ApiError.forbidden(
          `Teachers cannot set question status to "${payload.status}" via PATCH`
        );
      }
      question.status =
        payload.status === QUESTION_STATUSES.APPROVED
          ? QUESTION_STATUSES.PENDING_REVIEW
          : payload.status;
    } else if (isAdminRole(actorRole)) {
      if (
        payload.status === QUESTION_STATUSES.APPROVED &&
        actorRole === ROLES.ADMIN &&
        question.createdBy?.toString() === actorId
      ) {
        const settings = await getAppSettings();
        question.status = settings.allowSelfApprove
          ? QUESTION_STATUSES.APPROVED
          : QUESTION_STATUSES.PENDING_REVIEW;
      } else {
        question.status = payload.status;
      }
      if (question.status === QUESTION_STATUSES.APPROVED) {
        question.reviewedBy = auditCtx.actorId;
        question.reviewedAt = new Date();
      }
    }
  }

  // Approved question edits: bump version; if a teacher modifies any substantive field
  // (content, options, answer, solution, marks, type, difficulty, subject/chapter, academic,
  // nature, numericConfig, language, passage, or categorySlug), force re-review.
  const hasSubstantiveEdit = Boolean(
    payload.content !== undefined ||
      payload.options !== undefined ||
      payload.answer !== undefined ||
      payload.solution !== undefined ||
      payload.marks !== undefined ||
      payload.type !== undefined ||
      payload.difficulty !== undefined ||
      payload.subjectId !== undefined ||
      payload.chapterId !== undefined ||
      payload.academic !== undefined ||
      payload.nature !== undefined ||
      payload.numericConfig !== undefined ||
      payload.language !== undefined ||
      payload.passageId !== undefined ||
      payload.categorySlug !== undefined
  );
  if (question.status === QUESTION_STATUSES.APPROVED && hasSubstantiveEdit) {
    question.version = (question.version || 1) + 1;
    if (!isAdminRole(actorRole)) {
      question.status = QUESTION_STATUSES.PENDING_REVIEW;
    }
  }

  if (payload.content || payload.options || payload.answer || payload.solution || payload.difficulty) {
    const nextRevisions = [...(question.revisions || []), previousSnapshot].slice(-15);
    question.revisions = nextRevisions;
  }

  await question.save();

  // B1: Reference-counted Cloudinary cleanup (never destroys assets still referenced by another doc)
  const nextPublicIds = extractAssetPublicIds(question);
  await cleanupReplacedAssets(previousPublicIds, nextPublicIds, {
    excludeQuestionId: question._id,
  });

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
  auditCtx = {},
  actor = null
) => {
  const config = REVIEW_ACTION_CONFIG[action];
  if (!config) {
    throw ApiError.badRequest(`Unsupported review action: ${action}`);
  }

  const question = await Question.findById(id);
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  const actorRole = normalizeRole(actor?.role || auditCtx.actorRole);
  const actorId = String(actor?.id || auditCtx.actorId || "");
  const isOwner = Boolean(question.createdBy && question.createdBy.toString() === actorId);

  if (actorRole === ROLES.TEACHER) {
    if (action === "SUBMIT") {
      if (!isOwner) {
        throw ApiError.forbidden("Teachers can only submit their own questions for review");
      }
    } else if (action === "ARCHIVE") {
      if (!isOwner || question.status !== QUESTION_STATUSES.DRAFT) {
        throw ApiError.forbidden("Teachers can only archive their own draft questions");
      }
    } else {
      throw ApiError.forbidden("Teachers cannot approve, reject, or restore questions");
    }
  }

  if (action === "APPROVE" && actorRole === ROLES.ADMIN && isOwner) {
    const settings = await getAppSettings();
    if (!settings.allowSelfApprove) {
      throw ApiError.forbidden("Admins cannot approve their own questions unless self-approval is enabled");
    }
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

  if (
    (action === "APPROVE" || action === "REJECT") &&
    question.createdBy &&
    question.createdBy.toString() !== actorId
  ) {
    await notifyUser({
      userId: question.createdBy,
      type: action === "APPROVE" ? "QUESTION_APPROVED" : "QUESTION_REJECTED",
      title:
        action === "APPROVE"
          ? "Your question was approved"
          : "Your question needs changes",
      body:
        reviewNotes ||
        (action === "APPROVE"
          ? "Your question is now live in the approved question bank."
          : "An admin rejected your question. Open Question Studio to revise it."),
      link: `/admin/studio?edit=${question._id}`,
      meta: { questionId: question._id.toString(), status: question.status },
    });
  }

  return question.toObject();
};

export const getQuestionRevisions = async (id) => {
  const question = await Question.findById(id)
    .select("version status difficulty content.text reviewNotes revisions updatedAt")
    .populate("revisions.editedBy", "fullName username role")
    .lean();
  if (!question) {
    throw ApiError.notFound("Question not found");
  }
  return {
    questionId: question._id.toString(),
    currentVersion: question.version || 1,
    currentStatus: question.status,
    currentDifficulty: question.difficulty,
    currentText: question.content?.text || "",
    revisions: [...(question.revisions || [])].reverse(),
  };
};

export const bulkReviewQuestions = async (
  { questionIds, action, reviewNotes = "" },
  auditCtx = {},
  actor = null
) => {
  const config = REVIEW_ACTION_CONFIG[action];
  if (!config) {
    throw ApiError.badRequest(`Unsupported bulk review action: ${action}`);
  }

  const actorRole = normalizeRole(actor?.role || auditCtx.actorRole);
  const actorId = String(actor?.id || auditCtx.actorId || "");
  if (actorRole !== ROLES.ADMIN && actorRole !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden("Only administrators can bulk review questions");
  }

  const findFilter = {
    _id: { $in: questionIds },
    status: { $in: config.allowedFrom },
  };
  if (action === "APPROVE" && actorRole === ROLES.ADMIN) {
    const settings = await getAppSettings();
    if (!settings.allowSelfApprove && actorId) {
      findFilter.createdBy = { $ne: actorId };
    }
  }

  const questions = await Question.find(findFilter)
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

export const deleteQuestion = async (id, auditCtx = {}, actor = null) => {
  const question = await Question.findById(id).select("+answer +solution").lean();
  if (!question) {
    throw ApiError.notFound("Question not found");
  }

  const actorRole = normalizeRole(actor?.role || auditCtx.actorRole || ROLES.SUPER_ADMIN);
  const actorId = String(actor?.id || auditCtx.actorId || "");

  if (actorRole === ROLES.TEACHER) {
    if (
      !question.createdBy ||
      question.createdBy.toString() !== actorId ||
      question.status !== QUESTION_STATUSES.DRAFT
    ) {
      throw ApiError.forbidden("Teachers can only delete their own draft questions");
    }
  }

  // ADMIN performs soft-delete (ARCHIVED); SUPER_ADMIN & teacher-own-draft hard-delete
  if (actorRole === ROLES.ADMIN) {
    await Question.updateOne({ _id: id }, { $set: { status: QUESTION_STATUSES.ARCHIVED } });
    if (question.passageId) {
      await syncPassageQuestionCount(question.passageId);
    }
    await recordAuditLog({
      ...auditCtx,
      action: "QUESTION_SOFT_DELETED",
      resourceType: "Question",
      resourceId: id,
      metadata: { domain: question.domain, type: question.type, previousStatus: question.status },
    });
    return { id, archived: true };
  }

  const publicIds = extractAssetPublicIds(question);
  await Question.deleteOne({ _id: id });
  const unreferenced = await filterUnreferencedPublicIds(publicIds);
  await destroyAssetsByPublicIds(unreferenced);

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

const BULK_IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;

/**
 * B5: Bulk question creation endpoint (max 200 items, per-item results, idempotency key).
 * Teachers can only create DRAFT / PENDING_REVIEW (never APPROVED).
 */
export const bulkCreateQuestions = async (
  { items = [], idempotencyKey = "" } = {},
  auditCtx = {},
  actorRole = ROLES.TEACHER
) => {
  const normRole = normalizeRole(actorRole);
  const cacheKey = idempotencyKey
    ? `${auditCtx.actorId || "anon"}:${String(idempotencyKey).trim()}`
    : "";

  if (cacheKey) {
    const existing = await BulkIdempotency.findOne({
      cacheKey,
      expiresAt: { $gt: new Date() },
    }).lean();
    if (existing?.payload) {
      return { ...existing.payload, replayed: true };
    }
  }

  const capped = items.slice(0, 200);
  const results = [];
  let created = 0;
  let duplicates = 0;
  let errors = 0;

  for (let i = 0; i < capped.length; i += 1) {
    const rawItem = capped[i];
    const parsed = createQuestionBodySchema.safeParse(rawItem);
    if (!parsed.success) {
      const fieldErrors = parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      }));
      errors += 1;
      results.push({
        index: i,
        status: "ERROR",
        error: fieldErrors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).join("; "),
        fieldErrors,
      });
      continue;
    }
    try {
      const sanitizedItem = { ...parsed.data };
      if (!isAdminRole(normRole)) {
        sanitizedItem.status =
          sanitizedItem.status === QUESTION_STATUSES.PENDING_REVIEW
            ? QUESTION_STATUSES.PENDING_REVIEW
            : QUESTION_STATUSES.DRAFT;
      }
      const doc = await createQuestion(sanitizedItem, auditCtx, normRole);
      created += 1;
      results.push({ index: i, status: "CREATED", id: doc._id.toString() });
    } catch (err) {
      if (err?.statusCode === 409) {
        duplicates += 1;
        results.push({
          index: i,
          status: "DUPLICATE",
          error: err.message,
          existingQuestionId: err.errors?.[0]?.existingQuestionId || null,
        });
      } else {
        errors += 1;
        results.push({
          index: i,
          status: "ERROR",
          error: err?.message || "Failed to create question",
        });
      }
    }
  }

  const payload = {
    results,
    summary: {
      total: capped.length,
      created,
      duplicates,
      errors,
    },
    ...(idempotencyKey && { idempotencyKey }),
  };

  if (cacheKey) {
    await BulkIdempotency.findOneAndUpdate(
      { cacheKey },
      {
        $set: {
          cacheKey,
          payload,
          expiresAt: new Date(Date.now() + BULK_IDEMPOTENCY_TTL_MS),
        },
      },
      { upsert: true }
    );
  }

  return payload;
};

export const bulkAssignSpotlight = async (
  { questionIds, categorySlug, topicSlug },
  auditCtx = {}
) => {
  const normalizedArena = String(categorySlug || "").trim().toLowerCase();
  const normalizedSpotlight = topicSlug ? String(topicSlug).trim().toLowerCase() : null;

  const docs = await Question.find({
    _id: { $in: questionIds },
  })
    .select("_id domain categorySlug topicSlug status")
    .lean();

  if (docs.length !== questionIds.length) {
    throw ApiError.notFound("One or more questions were not found");
  }

  for (const doc of docs) {
    if (doc.domain !== QUESTION_DOMAINS.NON_ACADEMIC) {
      throw ApiError.badRequest(
        "Only NON_ACADEMIC questions can be assigned to a Fun Spotlight"
      );
    }
    if (doc.categorySlug !== normalizedArena) {
      throw ApiError.badRequest(
        `Question ${doc._id} belongs to arena "${doc.categorySlug}", not "${normalizedArena}"`
      );
    }
  }

  // Pure re-tag: update only topicSlug; do NOT reset approval status or bump version
  const res = await Question.updateMany(
    {
      _id: { $in: questionIds },
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: normalizedArena,
    },
    { $set: { topicSlug: normalizedSpotlight } }
  );

  await recordAuditLog({
    ...auditCtx,
    action: "QUESTIONS_BULK_SPOTLIGHT_ASSIGNED",
    resourceType: "Question",
    resourceId: docs[0]._id,
    metadata: {
      categorySlug: normalizedArena,
      topicSlug: normalizedSpotlight,
      questionCount: docs.length,
      modifiedCount: res.modifiedCount ?? 0,
      questionIds: questionIds.map(String),
    },
  });

  return {
    matchedCount: res.matchedCount ?? docs.length,
    modifiedCount: res.modifiedCount ?? 0,
    categorySlug: normalizedArena,
    topicSlug: normalizedSpotlight,
  };
};
