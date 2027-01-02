import { Test } from "../models/test.model.js";
import { Blueprint } from "../models/blueprint.model.js";
import { Exam } from "../models/exam.model.js";
import { CurriculumVersion } from "../models/curriculum-version.model.js";
import { CurriculumSubject } from "../models/curriculum-subject.model.js";
import { CurriculumChapter } from "../models/curriculum-chapter.model.js";
import { QuestionCurriculumMapping } from "../models/question-curriculum-mapping.model.js";
import { QuestionExamMapping } from "../models/question-exam-mapping.model.js";
import {
  CURRICULUM_VERSION_STATUSES,
  MAPPING_STATUSES,
  VERIFICATION_STATUSES,
  QUESTION_EXAM_ROLES,
} from "../constants/curriculum.constants.js";
import { Chapter } from "../models/chapter.model.js";
import { Question } from "../models/question.model.js";
import { Passage } from "../models/passage.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  EVALUATION_MODES,
  SCORING_STRATEGIES,
  LANGUAGES,
} from "../constants/question.constants.js";
import {
  BLUEPRINT_STATUSES,
  TEST_CREATION_MODES,
  TEST_KINDS,
  FALLBACK_STRATEGIES,
} from "../constants/pattern.constants.js";
import { ROLES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/sanitize.js";
import { selectQuestionsForSection, shuffleArray, deduplicateByTranslationGroup } from "../utils/random-selection.js";
import { recordAuditLog } from "../utils/audit.js";

const isAdminRole = (role) => role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;

/**
 * Resolves QuestionExamMapping precedence for a given examId:
 * - Active + Verified mappings are explicitly eligible (strictly PAST_PAPER when isPyqOnly=true).
 * - Questions with explicit REJECTED/ARCHIVED/UNVERIFIED mappings (and no active+verified mapping
 *   for this exam) are explicitly excluded so stale legacy academic.examIds cannot resurrect them.
 * - Legacy academic.examIds / source.examCode remain supported for unmigrated questions.
 */
const resolveExamMappingClause = async ({
  examId,
  examCode = null,
  isPyqOnly = false,
  isPyqFilter = undefined,
  years = [],
}) => {
  const allMappings = await QuestionExamMapping.find({ examId })
    .select("questionId role status verificationStatus examYear")
    .lean();

  const eligibleIdSet = new Set();
  const mappedIdSet = new Set();

  for (const m of allMappings) {
    const qid = m.questionId.toString();
    mappedIdSet.add(qid);

    const isActiveVerified =
      m.status === MAPPING_STATUSES.ACTIVE &&
      m.verificationStatus === VERIFICATION_STATUSES.VERIFIED;
    if (!isActiveVerified) continue;

    if (isPyqOnly && m.role !== QUESTION_EXAM_ROLES.PAST_PAPER) continue;
    if (isPyqFilter === false && m.role === QUESTION_EXAM_ROLES.PAST_PAPER) continue;
    if (years.length > 0 && (!m.examYear || !years.includes(Number(m.examYear)))) continue;

    eligibleIdSet.add(qid);
  }

  const excludedIds = [];
  for (const qid of mappedIdSet) {
    if (!eligibleIdSet.has(qid)) excludedIds.push(qid);
  }

  const eligibleIds = [...eligibleIdSet];
  const mappedIds = [...mappedIdSet];

  // Legacy branch applies ONLY to questions that have NO QuestionExamMapping for this exam.
  const legacyExamOr = [{ "academic.examIds": examId }];
  if (examCode) {
    legacyExamOr.push({ "source.examCode": String(examCode).toUpperCase() });
  }
  const legacyBranch = { $or: legacyExamOr };
  if (mappedIds.length > 0) {
    legacyBranch._id = { $nin: mappedIds };
  }
  if (isPyqOnly) {
    legacyBranch["source.isPyq"] = true;
  } else if (isPyqFilter === false) {
    legacyBranch["source.isPyq"] = false;
  }
  if (years.length > 0) {
    legacyBranch["source.year"] = { $in: years };
  }

  const topOr = [legacyBranch];
  if (eligibleIds.length > 0) {
    topOr.push({ _id: { $in: eligibleIds } });
  }

  const clauses = [{ $or: topOr }];
  if (excludedIds.length > 0) {
    clauses.push({ _id: { $nin: excludedIds } });
  }
  return { clauses, eligibleIds, excludedIds };
};

const getUserIntelligenceSignals = async (userId, avoidDays = 30) => {
  const sinceDate =
    avoidDays > 0 ? new Date(Date.now() - avoidDays * 24 * 60 * 60 * 1000) : null;

  const [recentAttempts, recentResults, recentSubmitted] = await Promise.all([
    sinceDate
      ? TestAttempt.find({ userId, createdAt: { $gte: sinceDate } })
          .select("responses.questionId")
          .lean()
      : Promise.resolve([]),
    Result.find({ userId })
      .sort({ evaluatedAt: -1 })
      .limit(15)
      .select("topicBreakdown")
      .lean(),
    TestAttempt.find({ userId, state: { $in: ["SUBMITTED", "TIMED_OUT"] } })
      .sort({ submittedAt: -1 })
      .limit(10)
      .select("testId responses.questionId responses.selectedOptions responses.numericalAnswer")
      .lean(),
  ]);

  const recentlyAttemptedIds = [];
  for (const att of recentAttempts) {
    for (const r of att.responses || []) {
      if (r.questionId) recentlyAttemptedIds.push(r.questionId.toString());
    }
  }

  // Collect previously incorrect question IDs for mistakeRevisionRatio
  const mistakeQuestionIdSet = new Set();
  if (recentSubmitted.length > 0) {
    const testIds = [...new Set(recentSubmitted.map((a) => a.testId.toString()))];
    const pastTests = await Test.find({ _id: { $in: testIds } })
      .select("_id questionSnapshots.questionId questionSnapshots.type +questionSnapshots.answerSnapshot")
      .lean();
    const testMap = new Map(pastTests.map((t) => [t._id.toString(), t]));
    for (const att of recentSubmitted) {
      const t = testMap.get(att.testId.toString());
      if (!t) continue;
      const snapMap = new Map(
        (t.questionSnapshots || []).map((q) => [q.questionId.toString(), q])
      );
      for (const r of att.responses || []) {
        const qid = r.questionId?.toString();
        const snap = qid ? snapMap.get(qid) : null;
        if (!snap?.answerSnapshot) continue;
        const correctOpts = (snap.answerSnapshot.correctOptions || []).map((x) => String(x).toUpperCase()).sort();
        const selOpts = (r.selectedOptions || []).map((x) => String(x).toUpperCase()).sort();
        if (correctOpts.length > 0 && selOpts.length > 0) {
          if (correctOpts.join(",") !== selOpts.join(",")) {
            mistakeQuestionIdSet.add(qid);
          }
        } else if (
          snap.answerSnapshot.numericValue !== null &&
          snap.answerSnapshot.numericValue !== undefined &&
          r.numericalAnswer !== null &&
          r.numericalAnswer !== undefined
        ) {
          const tol = Number(snap.answerSnapshot.numericTolerance || 0);
          if (Math.abs(Number(r.numericalAnswer) - Number(snap.answerSnapshot.numericValue)) > tol) {
            mistakeQuestionIdSet.add(qid);
          }
        }
      }
    }
  }
  const mistakeQuestionIds = [...mistakeQuestionIdSet];

  // যেসব টপিকে গড় অ্যাকিউরেসি < 60%, সেগুলো Weak Topic হিসেবে চিহ্নিত হবে
  const topicStats = new Map();
  for (const res of recentResults) {
    for (const tb of res.topicBreakdown || []) {
      const prev = topicStats.get(tb.key) || { correct: 0, total: 0 };
      prev.correct += tb.correct || 0;
      prev.total += (tb.correct || 0) + (tb.incorrect || 0);
      topicStats.set(tb.key, prev);
    }
  }

  const weakTopicSlugs = [];
  for (const [slug, stat] of topicStats.entries()) {
    if (stat.total >= 2 && stat.correct / stat.total < 0.6) {
      weakTopicSlugs.push(slug);
    }
  }

  return { recentlyAttemptedIds, weakTopicSlugs, mistakeQuestionIds };
};

const buildSnapshotsForQuestions = async ({
  orderedItems, // [{ questionDoc, sectionKey, markingOverride, shuffleOptions }]
}) => {
  const passageIdSet = new Set();
  const questionSnapshots = [];
  let position = 1;

  for (const item of orderedItems) {
    const q = item.questionDoc;
    if (q.passageId) passageIdSet.add(q.passageId.toString());

    const rawOptions = (q.options || []).map((o) => ({
      key: o.key,
      content: o.content,
    }));
    // Option shuffling is disabled globally so A/B/C/D order always matches the question & solution
    const optionsSnapshot = rawOptions;

    const marksSnapshot = item.markingOverride || q.marks || {
      positive: 4,
      negative: 0,
      partial: 0,
      strategy: SCORING_STRATEGIES.EXACT_MATCH,
    };

    questionSnapshots.push({
      position,
      sectionKey: item.sectionKey,
      questionId: q._id,
      questionVersion: q.version || 1,
      passageId: q.passageId || null,
      type: q.type,
      difficulty: q.difficulty,
      subjectId: q.subjectId || null,
      chapterId: q.chapterId || null,
      topicSlug: q.topicSlug || null,
      curriculumMappingId: item.curriculumMappingId || null,
      numericConfig: q.numericConfig || {
        allowDecimal: false,
        decimalPlaces: 0,
        allowNegative: false,
      },
      contentSnapshot: q.content,
      optionsSnapshot,
      marksSnapshot,
      sourceSnapshot: q.source
        ? {
            isPyq: Boolean(q.source.isPyq),
            examCode: q.source.examCode || null,
            year: q.source.year || null,
            shift: q.source.shift || null,
            reference: q.source.reference || "",
          }
        : { isPyq: false, examCode: null, year: null, shift: null, reference: "" },
      answerSnapshot: q.answer || {},
      solutionSnapshot: q.solution || { hint: "", content: { text: "", assets: [] } },
    });

    position += 1;
  }

  let passageSnapshots = [];
  if (passageIdSet.size > 0) {
    const passages = await Passage.find({ _id: { $in: [...passageIdSet] } }).lean();
    passageSnapshots = passages.map((p) => ({
      passageId: p._id,
      title: p.title || "",
      contentSnapshot: p.content,
    }));
  }

  return { questionSnapshots, passageSnapshots };
};

const stripSecretSnapshots = (testObj) => ({
  ...testObj,
  questionSnapshots: (testObj.questionSnapshots || []).map((q) => {
    const copy = { ...q };
    delete copy.answerSnapshot;
    delete copy.solutionSnapshot;
    return copy;
  }),
});

/**
 * ইন্টেলিজেন্ট অটো-টেস্ট জেনারেটর (Blueprint অথবা Custom Filter থেকে)
 */
export const generateAutoTest = async (payload, user, auditCtx = {}) => {
  const userId = user.id;
  const allowPublic = isAdminRole(user.role) && Boolean(payload.isPublic);

  if (payload.blueprintId) {
    const blueprint = await Blueprint.findById(payload.blueprintId).lean();
    if (!blueprint) {
      throw ApiError.notFound("Blueprint not found");
    }
    if (
      blueprint.status !== BLUEPRINT_STATUSES.PUBLISHED &&
      !isAdminRole(user.role)
    ) {
      throw ApiError.badRequest("Selected blueprint is not published");
    }

    const policy = blueprint.intelligencePolicy || {};
    const instructions = blueprint.instructions || {};
    const { recentlyAttemptedIds, weakTopicSlugs, mistakeQuestionIds } =
      await getUserIntelligenceSignals(
        userId,
        policy.avoidRecentlyAttemptedDays ?? 30
      );

    let blueprintExam = null;
    if (blueprint.domain === QUESTION_DOMAINS.ACADEMIC && blueprint.examId) {
      blueprintExam = await Exam.findById(blueprint.examId).select("name code").lean();
    }

    // ফিক্সড রুল: preserveSubjectOrder: true — সেকশন order অনুযায়ী সাজানো থাকবে
    const sortedSections = [...blueprint.sections].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );

    const usedQuestionIds = new Set();
    const usedTranslationGroupIds = new Set();
    const orderedItems = [];
    const testSections = [];

    for (const sec of sortedSections) {
      const rules = sec.selectionRules || {};
      const qFilter = {
        domain: blueprint.domain,
        status: QUESTION_STATUSES.APPROVED,
        ...(payload.language && payload.language !== "ALL" ? { language: payload.language } : {}),
        type: { $in: rules.questionTypes },
      };

      const bpAndClauses = [];
      if (
        blueprint.domain === QUESTION_DOMAINS.ACADEMIC &&
        Array.isArray(blueprint.curriculumVersionIds) &&
        blueprint.curriculumVersionIds.length > 0
      ) {
        const publishedBpVersions = await CurriculumVersion.find({
          _id: { $in: blueprint.curriculumVersionIds },
          status: CURRICULUM_VERSION_STATUSES.PUBLISHED,
        })
          .select("_id")
          .lean();
        const validVerIds = publishedBpVersions.map((v) => v._id);
        const currMappedQIds =
          validVerIds.length > 0
            ? await QuestionCurriculumMapping.distinct("questionId", {
                curriculumVersionId: { $in: validVerIds },
                mappingStatus: MAPPING_STATUSES.ACTIVE,
                verificationStatus: VERIFICATION_STATUSES.VERIFIED,
              })
            : [];
        bpAndClauses.push({ _id: { $in: currMappedQIds } });
      }
      if (blueprint.domain === QUESTION_DOMAINS.ACADEMIC && blueprint.examId) {
        const { clauses } = await resolveExamMappingClause({
          examId: blueprint.examId,
          examCode: blueprintExam?.code || null,
        });
        bpAndClauses.push(...clauses);
      }
      if (bpAndClauses.length > 0) {
        qFilter.$and = [...(qFilter.$and || []), ...bpAndClauses];
      }
      if (rules.subjectIds?.length > 0) {
        qFilter.subjectId = { $in: rules.subjectIds };
      }
      if (rules.chapterIds?.length > 0) {
        if (
          payload.classLevel &&
          Array.isArray(blueprint.classLevels) &&
          blueprint.classLevels.length > 0
        ) {
          const matchingChapters = await Chapter.find({
            _id: { $in: rules.chapterIds },
            classLevels: payload.classLevel,
          })
            .select("_id")
            .lean();
          qFilter.chapterId = { $in: matchingChapters.map((c) => c._id) };
        } else {
          qFilter.chapterId = { $in: rules.chapterIds };
        }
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

      const rawCandidates = await Question.find(qFilter)
        .select("+answer +solution")
        .lean();

      let candidates = rawCandidates.filter((q) => {
        if (usedQuestionIds.has(q._id.toString())) return false;
        const gid = q.translationGroupId ? String(q.translationGroupId).trim() : "";
        if (gid && usedTranslationGroupIds.has(gid)) return false;
        return true;
      });
      if (payload.language === "ALL") {
        candidates = deduplicateByTranslationGroup(candidates, LANGUAGES.EN);
      }

      let picked;
      try {
        picked = selectQuestionsForSection({
          sectionKey: sec.key,
          candidates,
          questionCount: sec.questionCount,
          difficultyMix: rules.difficultyMix || { easy: 20, medium: 40, hard: 40 },
          chapterRules: rules.chapterRules || {},
          passageRules: rules.passageRules || {
            allowPassages: false,
            maxPassages: 0,
            atomicGroup: true,
          },
          pyqMix: rules.pyqMix || null,
          recentlyAttemptedIds,
          mistakeQuestionIds,
          mistakeRevisionRatio: policy.mistakeRevisionRatio || 0,
          weakTopicSlugs,
          prioritizeWeakTopics: policy.prioritizeWeakTopics ?? true,
          shuffleQuestions: instructions.shuffleQuestions ?? true,
          fallbackStrategy:
            payload.fallbackStrategy ||
            policy.fallbackStrategy ||
            FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
        });
      } catch (err) {
        if (
          err instanceof ApiError &&
          /Insufficient approved questions/i.test(err.message) &&
          blueprint.domain === QUESTION_DOMAINS.ACADEMIC &&
          blueprint.examId
        ) {
          const baseWithoutExam = { ...qFilter };
          delete baseWithoutExam.$or;
          delete baseWithoutExam.$and;
          delete baseWithoutExam["academic.examIds"];
          const untaggedExcluded = await Question.countDocuments({
            ...baseWithoutExam,
            $and: [
              { $or: [{ "academic.examIds": { $exists: false } }, { "academic.examIds": { $size: 0 } }] },
              { $or: [{ "source.examCode": { $exists: false } }, { "source.examCode": null }, { "source.examCode": "" }] },
            ],
          });
          if (untaggedExcluded > 0) {
            throw ApiError.badRequest(
              `${err.message} (${untaggedExcluded} matching question(s) excluded because they have no exam tag [academic.examIds / source.examCode])`
            );
          }
        }
        throw err;
      }

      for (const q of picked) {
        usedQuestionIds.add(q._id.toString());
        if (q.translationGroupId) {
          usedTranslationGroupIds.add(String(q.translationGroupId).trim());
        }
        orderedItems.push({
          questionDoc: q,
          sectionKey: sec.key,
          markingOverride: sec.marking,
          shuffleOptions: false,
        });
      }

      testSections.push({
        key: sec.key,
        title: sec.title,
        order: sec.order ?? 0,
        attemptLimit: sec.attemptLimit ?? null,
        sectionTimeLimitSec: sec.sectionTimeLimitSec ?? null,
        evaluationMode: sec.evaluationMode || EVALUATION_MODES.AUTO,
      });
    }

    const { questionSnapshots, passageSnapshots } = await buildSnapshotsForQuestions({
      orderedItems,
    });

    const created = await Test.create({
      title: payload.title || `${blueprint.title} (${payload.language})`,
      domain: blueprint.domain,
      creationMode: TEST_CREATION_MODES.AUTO,
      testKind:
        blueprint.domain === QUESTION_DOMAINS.NON_ACADEMIC
          ? TEST_KINDS.FUN_QUIZ
          : TEST_KINDS.FULL_SYLLABUS,
      language: payload.language === "ALL" ? LANGUAGES.EN : payload.language,
      blueprintId: blueprint._id,
      blueprintVersion: blueprint.version,
      filters: {
        examId: blueprint.examId || null,
        categorySlug: blueprint.categorySlug || null,
      },
      sections: testSections,
      passageSnapshots,
      questionSnapshots,
      durationSeconds: blueprint.durationSeconds,
      totalMarks: blueprint.totalMarks,
      isPublic: allowPublic,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      createdBy: userId,
    });

    return stripSecretSnapshots(created.toObject());
  }

  // Custom Filter Auto-Test (Chapter-wise / Topic-wise / PYQ / Fun Quiz)
  const { recentlyAttemptedIds, weakTopicSlugs } =
    await getUserIntelligenceSignals(userId, 14);

  const qFilter = {
    domain: payload.domain,
    status: QUESTION_STATUSES.APPROVED,
  };
  if (payload.language && payload.language !== "ALL") {
    qFilter.language = payload.language;
  }

  let selectedExam = null;
  if (payload.questionTypes?.length > 0) {
    qFilter.type = { $in: payload.questionTypes };
  }
  const customAndClauses = [];
  let activeCurriculumVersion = null;
  let curriculumMappingByQId = new Map();
  if (payload.domain === QUESTION_DOMAINS.ACADEMIC) {
    if (
      !payload.curriculumVersionId &&
      ((payload.curriculumSubjectIds?.length || 0) > 0 ||
        (payload.curriculumChapterIds?.length || 0) > 0)
    ) {
      throw ApiError.badRequest(
        "curriculumVersionId is required when filtering by curriculumSubjectIds or curriculumChapterIds"
      );
    }

    // Strict curriculum-constrained test generation: never silently fall back to another board's questions
    if (payload.curriculumVersionId) {
      activeCurriculumVersion = await CurriculumVersion.findById(payload.curriculumVersionId)
        .populate("boardId", "name shortName code")
        .populate("classId", "name code")
        .populate("academicSessionId", "name code")
        .lean();
      if (!activeCurriculumVersion) {
        throw ApiError.notFound("Selected curriculum version not found");
      }
      if (
        activeCurriculumVersion.status !== CURRICULUM_VERSION_STATUSES.PUBLISHED &&
        !(payload.includeArchivedCurriculum && isAdminRole(user.role))
      ) {
        throw ApiError.badRequest(
          "Selected curriculum version is not published and cannot be used for practice tests"
        );
      }

      if (
        payload.boardId &&
        String(payload.boardId) !== String(activeCurriculumVersion.boardId?._id)
      ) {
        throw ApiError.badRequest(
          "Selected boardId does not match the selected curriculum version"
        );
      }
      if (
        payload.classId &&
        String(payload.classId) !== String(activeCurriculumVersion.classId?._id)
      ) {
        throw ApiError.badRequest(
          "Selected classId does not match the selected curriculum version"
        );
      }
      if (
        payload.academicSessionId &&
        String(payload.academicSessionId) !== String(activeCurriculumVersion.academicSessionId?._id)
      ) {
        throw ApiError.badRequest(
          "Selected academicSessionId does not match the selected curriculum version"
        );
      }

      if (payload.curriculumSubjectIds?.length > 0) {
        const uniqueSubIds = [...new Set(payload.curriculumSubjectIds.map(String))];
        const validSubCount = await CurriculumSubject.countDocuments({
          _id: { $in: uniqueSubIds },
          curriculumVersionId: activeCurriculumVersion._id,
          isActive: true,
        });
        if (validSubCount !== uniqueSubIds.length) {
          throw ApiError.badRequest(
            "One or more curriculumSubjectIds do not belong to the selected curriculum version"
          );
        }
      }

      if (payload.curriculumChapterIds?.length > 0) {
        const uniqueChIds = [...new Set(payload.curriculumChapterIds.map(String))];
        const chFilter = {
          _id: { $in: uniqueChIds },
          curriculumVersionId: activeCurriculumVersion._id,
          isActive: true,
        };
        if (payload.curriculumSubjectIds?.length > 0) {
          chFilter.curriculumSubjectId = { $in: payload.curriculumSubjectIds };
        }
        const validChCount = await CurriculumChapter.countDocuments(chFilter);
        if (validChCount !== uniqueChIds.length) {
          throw ApiError.badRequest(
            "One or more curriculumChapterIds do not belong to the selected curriculum version/subjects"
          );
        }
      }

      const mapFilter = {
        curriculumVersionId: activeCurriculumVersion._id,
        mappingStatus: MAPPING_STATUSES.ACTIVE,
        verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      };
      if (payload.curriculumSubjectIds?.length > 0) {
        mapFilter.curriculumSubjectId = { $in: payload.curriculumSubjectIds };
      }
      if (payload.curriculumChapterIds?.length > 0) {
        mapFilter.curriculumChapterId = { $in: payload.curriculumChapterIds };
      }
      if (payload.topicSlugs?.length > 0) {
        mapFilter.topicSlug = { $in: payload.topicSlugs };
      }

      const mappings = await QuestionCurriculumMapping.find(mapFilter)
        .select("_id questionId")
        .lean();

      if (mappings.length === 0) {
        throw ApiError.badRequest(
          "No approved questions are mapped to the selected board curriculum/chapter yet."
        );
      }

      const mappedQuestionIds = [];
      for (const m of mappings) {
        const qid = m.questionId.toString();
        if (!curriculumMappingByQId.has(qid)) {
          curriculumMappingByQId.set(qid, m._id);
          mappedQuestionIds.push(m.questionId);
        }
      }
      qFilter._id = { $in: mappedQuestionIds };
    }

    if (payload.examId) {
      selectedExam = await Exam.findById(payload.examId).select("name code isCurriculumBound").lean();
      const { clauses } = await resolveExamMappingClause({
        examId: payload.examId,
        examCode: selectedExam?.code || null,
        isPyqOnly: payload.isPyq === true,
        isPyqFilter: payload.isPyq,
        years: payload.years || [],
      });
      customAndClauses.push(...clauses);
    }
    if (payload.classLevels?.length > 0) {
      customAndClauses.push({
        $or: [
          { "academic.classLevels": { $in: payload.classLevels } },
          { "academic.classLevels": { $size: 0 } },
          { "academic.classLevels": { $exists: false } },
        ],
      });
    }
    if (payload.subjectIds?.length > 0) qFilter.subjectId = { $in: payload.subjectIds };
    if (payload.chapterIds?.length > 0) qFilter.chapterId = { $in: payload.chapterIds };
    if (payload.topicSlugs?.length > 0 && !payload.curriculumVersionId) {
      qFilter.topicSlug = { $in: payload.topicSlugs };
    }
    if (!payload.examId) {
      if (typeof payload.isPyq === "boolean") qFilter["source.isPyq"] = payload.isPyq;
      if (payload.years?.length > 0) qFilter["source.year"] = { $in: payload.years };
    }
  } else {
    const arenas =
      payload.categorySlugs?.length > 0
        ? payload.categorySlugs
        : payload.categorySlug
          ? [payload.categorySlug]
          : [];
    if (arenas.length === 1) {
      qFilter.categorySlug = arenas[0];
    } else if (arenas.length > 1) {
      qFilter.categorySlug = { $in: arenas };
    }
    if (payload.topicSlugs?.length > 0) {
      const hasUnsorted = payload.topicSlugs.includes("__unsorted__");
      const realSlugs = payload.topicSlugs.filter((slug) => slug !== "__unsorted__");
      if (hasUnsorted && realSlugs.length > 0) {
        customAndClauses.push({
          $or: [
            { topicSlug: { $in: realSlugs } },
            { topicSlug: null },
            { topicSlug: "" },
            { topicSlug: { $exists: false } },
          ],
        });
      } else if (hasUnsorted) {
        customAndClauses.push({
          $or: [
            { topicSlug: null },
            { topicSlug: "" },
            { topicSlug: { $exists: false } },
          ],
        });
      } else {
        qFilter.topicSlug = { $in: realSlugs };
      }
    }
  }
  if (customAndClauses.length > 0) {
    qFilter.$and = customAndClauses;
  }

  const rawCustomCandidates = await Question.find(qFilter).select("+answer +solution").lean();
  const candidates =
    payload.language === "ALL"
      ? deduplicateByTranslationGroup(rawCustomCandidates, LANGUAGES.EN)
      : rawCustomCandidates;
  let picked;
  try {
    picked = selectQuestionsForSection({
      sectionKey: "PRACTICE_MAIN",
      candidates,
      questionCount: payload.questionCount,
      difficultyMix: payload.difficultyMix || { easy: 20, medium: 40, hard: 40 },
      passageRules: { allowPassages: true, maxPassages: 2, atomicGroup: true },
      recentlyAttemptedIds,
      weakTopicSlugs,
      prioritizeWeakTopics: true,
      shuffleQuestions: true,
      fallbackStrategy: payload.fallbackStrategy || FALLBACK_STRATEGIES.RELAX_REPEAT,
    });
  } catch (err) {
    if (
      err instanceof ApiError &&
      /Insufficient approved questions/i.test(err.message) &&
      payload.domain === QUESTION_DOMAINS.ACADEMIC
    ) {
      const notes = [];
      if (payload.examId) {
        const baseWithoutExam = { ...qFilter };
        delete baseWithoutExam.$or;
        delete baseWithoutExam.$and;
        delete baseWithoutExam["academic.examIds"];
        const untaggedExcluded = await Question.countDocuments({
          ...baseWithoutExam,
          $and: [
            { $or: [{ "academic.examIds": { $exists: false } }, { "academic.examIds": { $size: 0 } }] },
            { $or: [{ "source.examCode": { $exists: false } }, { "source.examCode": null }, { "source.examCode": "" }] },
          ],
        });
        if (untaggedExcluded > 0) {
          notes.push(`${untaggedExcluded} matching question(s) excluded because they have no exam tag [academic.examIds / source.examCode]`);
        }
      }
      if (payload.classLevels?.length > 0) {
        const baseWithoutClass = { ...qFilter };
        delete baseWithoutClass.$and;
        const otherClassCount = await Question.countDocuments({
          ...baseWithoutClass,
          "academic.classLevels.0": { $exists: true },
          "academic.classLevels": { $nin: payload.classLevels },
        });
        if (otherClassCount > 0) {
          notes.push(`${otherClassCount} question(s) belong to another class level outside [${payload.classLevels.join(", ")}]`);
        }
      }
      if (notes.length > 0) {
        throw ApiError.badRequest(`${err.message} (${notes.join("; ")})`);
      }
    }
    throw err;
  }

  const orderedItems = picked.map((q) => ({
    questionDoc: q,
    sectionKey: "PRACTICE_MAIN",
    markingOverride: null,
    shuffleOptions: false,
    curriculumMappingId: curriculumMappingByQId.get(q._id.toString()) || null,
  }));

  const { questionSnapshots, passageSnapshots } = await buildSnapshotsForQuestions({
    orderedItems,
  });

  const totalMarks = questionSnapshots.reduce(
    (sum, q) => sum + Number(q.marksSnapshot?.positive ?? 4),
    0
  );
  const durationSeconds =
    payload.durationSeconds ||
    Math.max(180, questionSnapshots.reduce((sum, q) => sum + 90, 0));

  const created = await Test.create({
    title:
      payload.title ||
      (payload.domain === QUESTION_DOMAINS.NON_ACADEMIC
        ? `Fun Quiz: ${payload.categorySlugs?.length > 0 ? payload.categorySlugs.join(", ") : payload.categorySlug}`
        : selectedExam?.name
          ? `${selectedExam.name} Practice (${questionSnapshots.length} Qs)`
          : `Custom Practice Test (${questionSnapshots.length} Qs)`),
    domain: payload.domain,
    creationMode: TEST_CREATION_MODES.AUTO,
    testKind: payload.testKind,
    language:
      payload.language === "ALL"
        ? picked[0]?.language || LANGUAGES.EN
        : payload.language,
    filters: {
      examId: payload.examId || null,
      boardId: payload.boardId || activeCurriculumVersion?.boardId?._id || null,
      classId: payload.classId || activeCurriculumVersion?.classId?._id || null,
      academicSessionId: payload.academicSessionId || activeCurriculumVersion?.academicSessionId?._id || null,
      curriculumVersionId: activeCurriculumVersion?._id || null,
      curriculumSubjectIds: payload.curriculumSubjectIds || [],
      curriculumChapterIds: payload.curriculumChapterIds || [],
      subjectIds: payload.subjectIds || [],
      chapterIds: payload.chapterIds || [],
      topicSlugs: payload.topicSlugs || [],
      categorySlug: payload.categorySlug || payload.categorySlugs?.[0] || null,
      categorySlugs: payload.categorySlugs || (payload.categorySlug ? [payload.categorySlug] : []),
      classLevels: payload.classLevels || [],
      isPyq: payload.isPyq ?? null,
      years: payload.years || [],
    },
    sections: [
      {
        key: "PRACTICE_MAIN",
        title: "Main Section",
        order: 0,
        attemptLimit: null,
        sectionTimeLimitSec: null,
        evaluationMode: EVALUATION_MODES.AUTO,
      },
    ],
    passageSnapshots,
    questionSnapshots,
    durationSeconds,
    totalMarks: Math.max(1, totalMarks),
    isPublic: allowPublic,
    status: BLUEPRINT_STATUSES.PUBLISHED,
    createdBy: userId,
  });

  if (allowPublic) {
    await recordAuditLog({
      ...auditCtx,
      action: "PUBLIC_TEST_GENERATED",
      resourceType: "Test",
      resourceId: created._id,
      metadata: { title: created.title, questionCount: questionSnapshots.length },
    });
  }

  return stripSecretSnapshots(created.toObject());
};

/**
 * অ্যাডমিন হাতে প্রশ্ন বেছে Curated Manual Test বানাবে
 */
export const createManualTest = async (payload, auditCtx = {}, user = null) => {
  const actorRole = user?.role || auditCtx?.actorRole;
  const allowPublic = isAdminRole(actorRole);
  const allIds = [
    ...new Set(payload.sections.flatMap((s) => s.questionIds.map(String))),
  ];
  const questions = await Question.find({
    _id: { $in: allIds },
    status: QUESTION_STATUSES.APPROVED,
  })
    .select("+answer +solution")
    .lean();

  const questionMap = new Map(questions.map((q) => [q._id.toString(), q]));
  const missing = allIds.filter((id) => !questionMap.has(id));
  if (missing.length > 0) {
    throw ApiError.badRequest(
      "Some selected questions were not found or are not APPROVED",
      missing.map((id) => ({ field: "questionIds", questionId: id }))
    );
  }

  const sortedSections = [...payload.sections].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );

  const orderedItems = [];
  const testSections = [];
  let totalMarks = 0;

  for (const sec of sortedSections) {
    testSections.push({
      key: sec.key,
      title: sec.title,
      order: sec.order ?? 0,
      attemptLimit: sec.attemptLimit ?? null,
      sectionTimeLimitSec: sec.sectionTimeLimitSec ?? null,
      evaluationMode: sec.evaluationMode || EVALUATION_MODES.AUTO,
    });

    const secMarksList = [];
    for (const qid of sec.questionIds) {
      const q = questionMap.get(String(qid));
      const marking = sec.markingOverride || q.marks;
      secMarksList.push(Number(marking?.positive ?? 4));
      orderedItems.push({
        questionDoc: q,
        sectionKey: sec.key,
        markingOverride: sec.markingOverride || null,
        shuffleOptions: false,
      });
    }

    const countedMarks =
      sec.attemptLimit && sec.attemptLimit < secMarksList.length
        ? secMarksList.slice(0, sec.attemptLimit)
        : secMarksList;
    totalMarks += countedMarks.reduce((a, b) => a + b, 0);
  }

  const { questionSnapshots, passageSnapshots } = await buildSnapshotsForQuestions({
    orderedItems,
  });

  const created = await Test.create({
    title: payload.title,
    domain: payload.domain,
    creationMode: TEST_CREATION_MODES.MANUAL,
    testKind: payload.testKind,
    language: payload.language,
    sections: testSections,
    passageSnapshots,
    questionSnapshots,
    durationSeconds: payload.durationSeconds,
    totalMarks: Math.max(1, totalMarks),
    isPublic: allowPublic ? (payload.isPublic ?? true) : false,
    status: BLUEPRINT_STATUSES.PUBLISHED,
    createdBy: auditCtx.actorId,
  });

  await recordAuditLog({
    ...auditCtx,
    action: "MANUAL_TEST_CREATED",
    resourceType: "Test",
    resourceId: created._id,
    metadata: { title: created.title, totalMarks: created.totalMarks },
  });

  return stripSecretSnapshots(created.toObject());
};

export const listTests = async (query = {}, user = null) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = { status: BLUEPRINT_STATUSES.PUBLISHED };

  if (query.mine && user) {
    filter.createdBy = user.id;
  } else if (user && isAdminRole(user.role)) {
    if (typeof query.isPublic === "boolean") filter.isPublic = query.isPublic;
  } else if (user) {
    filter.$or = [{ isPublic: true }, { createdBy: user.id }];
  } else {
    filter.isPublic = true;
  }

  if (query.domain) filter.domain = query.domain;
  if (query.testKind) filter.testKind = query.testKind;
  if (query.language) filter.language = query.language;
  if (query.search) {
    filter.title = new RegExp(escapeRegex(query.search), "i");
  }

  const [items, total] = await Promise.all([
    Test.find(filter)
      .select("-questionSnapshots -passageSnapshots")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Test.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getTestById = async (id, user = null) => {
  const test = await Test.findById(id).lean();
  if (!test) {
    throw ApiError.notFound("Test not found");
  }

  const canAccess =
    test.isPublic ||
    (user && (isAdminRole(user.role) || test.createdBy.toString() === user.id));

  if (!canAccess) {
    throw ApiError.forbidden("You do not have access to this test");
  }

  return stripSecretSnapshots(test);
};

export const deleteTest = async (id, user, auditCtx = {}) => {
  const test = await Test.findById(id).lean();
  if (!test) {
    throw ApiError.notFound("Test not found");
  }

  const isOwner = test.createdBy.toString() === user.id;
  if (!isOwner && !isAdminRole(user.role)) {
    throw ApiError.forbidden("You do not have permission to delete this test");
  }

  const hasAttempts = await TestAttempt.exists({ testId: id });
  if (hasAttempts) {
    throw ApiError.conflict("Cannot delete a test that already has student attempts");
  }

  await Test.deleteOne({ _id: id });

  if (isAdminRole(user.role)) {
    await recordAuditLog({
      ...auditCtx,
      action: "TEST_DELETED",
      resourceType: "Test",
      resourceId: id,
      metadata: { title: test.title },
    });
  }

  return { id };
};
