/**
 * Idempotent, Non-Destructive Migration Script:
 * Migrates existing Academic Questions in the Central Question Bank into
 * QuestionCurriculumMapping and QuestionExamMapping without duplicating questions
 * or modifying/deleting legacy fields.
 *
 * Verification Policy:
 * - Auto-migrated mappings ALWAYS start as verificationStatus = UNVERIFIED with
 *   verifiedBy = null and verifiedAt = null. Legacy chapter IDs and exam tags are
 *   not proof of official curriculum/exam verification.
 * - Existing verified/manual/archived mappings are NEVER downgraded or overwritten on rerun.
 * - Dry-run mode (--dry-run) performs ZERO database writes (including no baseline seeding).
 *
 * Usage:
 *   node scripts/migrate-curriculum-question-bank.js --dry-run
 *   node scripts/migrate-curriculum-question-bank.js
 */
import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { logger } from "../src/config/logger.js";
import { seedCurriculumBaseline } from "../src/database/seeds/curriculum.seed.js";
import { Board } from "../src/models/board.model.js";
import { GradeClass } from "../src/models/grade-class.model.js";
import { AcademicSession } from "../src/models/academic-session.model.js";
import { CurriculumVersion } from "../src/models/curriculum-version.model.js";
import { CurriculumSubject } from "../src/models/curriculum-subject.model.js";
import { CurriculumChapter } from "../src/models/curriculum-chapter.model.js";
import { Exam } from "../src/models/exam.model.js";
import { Question } from "../src/models/question.model.js";
import { QuestionCurriculumMapping } from "../src/models/question-curriculum-mapping.model.js";
import { QuestionExamMapping } from "../src/models/question-exam-mapping.model.js";
import { QUESTION_DOMAINS } from "../src/constants/question.constants.js";
import {
  CURRICULUM_VERSION_STATUSES,
  MAPPING_STATUSES,
  VERIFICATION_STATUSES,
  QUESTION_EXAM_ROLES,
  EXAM_TYPES,
} from "../src/constants/curriculum.constants.js";

const COMPETITIVE_CODES = new Set(["JEE_MAIN", "JEE_ADV", "WBJEE", "NEET_UG"]);

const parseBoardClassFromExamCode = (code = "", knownBoardCodes = new Set(), knownClassCodes = new Set()) => {
  const match = String(code).trim().toUpperCase().match(/^([A-Z0-9]+)_(\d{1,2})$/);
  if (!match) return null;
  const [, boardCode, classCode] = match;
  if (knownBoardCodes.has(boardCode) && knownClassCodes.has(classCode)) {
    return `${boardCode}::${classCode}`;
  }
  return null;
};

export const migrateQuestionBankToCurriculumMappings = async ({
  dryRun = false,
  batchSize = 100,
} = {}) => {
  if (!dryRun) {
    await seedCurriculumBaseline();
  }

  const [boards, classes, sessions, exams, publishedVersions, currSubjects, allCurrChapters] =
    await Promise.all([
      Board.find().lean(),
      GradeClass.find().lean(),
      AcademicSession.find().lean(),
      Exam.find().lean(),
      CurriculumVersion.find({ status: CURRICULUM_VERSION_STATUSES.PUBLISHED }).lean(),
      CurriculumSubject.find({ isActive: true }).select("_id curriculumVersionId").lean(),
      CurriculumChapter.find({ legacyChapterId: { $ne: null }, isActive: true }).lean(),
    ]);

  const boardCodeById = new Map(boards.map((b) => [b._id.toString(), b.code]));
  const knownBoardCodes = new Set(boards.map((b) => b.code));
  const classCodeById = new Map(classes.map((c) => [c._id.toString(), c.code]));
  const knownClassCodes = new Set(classes.map((c) => c.code));
  const sessionById = new Map(sessions.map((s) => [s._id.toString(), s]));
  const defaultSession = sessions.find((s) => s.isDefault) || null;
  const examById = new Map(exams.map((e) => [e._id.toString(), e]));
  const examByCode = new Map(exams.map((e) => [e.code.toUpperCase(), e]));

  const currSubjectVersionMap = new Map(
    currSubjects.map((cs) => [cs._id.toString(), cs.curriculumVersionId.toString()])
  );

  // Map "(BOARD_CODE::CLASS_CODE)" -> validated PUBLISHED CurriculumVersion
  const versionByBoardClass = new Map();
  const invalidPublishedVersions = [];
  for (const v of publishedVersions) {
    const bCode = boardCodeById.get(v.boardId?.toString());
    const cCode = classCodeById.get(v.classId?.toString());
    const sess = sessionById.get(v.academicSessionId?.toString());
    if (!bCode || !cCode || !sess) {
      invalidPublishedVersions.push(v._id.toString());
      continue;
    }
    if (defaultSession && v.academicSessionId.toString() !== defaultSession._id.toString()) {
      continue;
    }
    versionByBoardClass.set(`${bCode}::${cCode}`, v);
  }

  // Index validated CurriculumChapters by "(curriculumVersionId::legacyChapterId)"
  const currChapterLookup = new Map();
  for (const cc of allCurrChapters) {
    const verId = cc.curriculumVersionId?.toString();
    const subId = cc.curriculumSubjectId?.toString();
    if (!verId || !subId) continue;
    // Referential consistency: chapter's subject must belong to the same curriculum version
    if (currSubjectVersionMap.get(subId) !== verId) continue;
    currChapterLookup.set(`${verId}::${cc.legacyChapterId.toString()}`, cc);
  }

  const unresolvedByReason = {
    UNKNOWN_EXAM_REFERENCE: 0,
    NO_PUBLISHED_CURRICULUM_VERSION: 0,
    MISSING_LEGACY_CHAPTER_ID: 0,
    NO_MATCHING_CURRICULUM_CHAPTER: 0,
    INVALID_PYQ_YEAR: 0,
    UNTAGGED_ACADEMIC_QUESTION: 0,
  };

  const stats = {
    dryRun,
    totalAcademicScanned: 0,
    totalNonAcademicPreserved: await Question.countDocuments({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
    }),
    eligibleForCurriculumMapping: 0,
    curriculumMappingsCreated: 0,
    curriculumMappingsAlreadyExisted: 0,
    eligibleForExamMapping: 0,
    examMappingsCreated: 0,
    examMappingsAlreadyExisted: 0,
    skippedCount: 0,
    unresolvedCount: 0,
    unresolvedByReason,
    sampleUnresolved: [],
    failedCount: 0,
    sampleFailures: [],
    invalidPublishedVersionsCount: invalidPublishedVersions.length,
    flaggedNeedsReview: 0,
    sampleNeedsReviewIds: [],
  };

  const recordUnresolved = (questionId, reason, detail) => {
    stats.unresolvedCount += 1;
    unresolvedByReason[reason] = (unresolvedByReason[reason] || 0) + 1;
    if (stats.sampleUnresolved.length < 50) {
      stats.sampleUnresolved.push({
        questionId: String(questionId),
        reason,
        detail,
      });
    }
  };

  const cursor = Question.find({ domain: QUESTION_DOMAINS.ACADEMIC })
    .select("_id subjectId chapterId topicSlug academic source")
    .lean()
    .cursor({ batchSize });

  for await (const q of cursor) {
    stats.totalAcademicScanned += 1;

    try {
      const linkedExamCodes = new Set();
      const rawLegacyExamIds = [];

      for (const eid of q.academic?.examIds || []) {
        const eidStr = eid.toString();
        rawLegacyExamIds.push(eidStr);
        const ex = examById.get(eidStr);
        if (ex?.code) {
          linkedExamCodes.add(ex.code.toUpperCase());
        } else {
          recordUnresolved(
            q._id,
            "UNKNOWN_EXAM_REFERENCE",
            `academic.examIds contains unknown Exam ID ${eidStr}`
          );
        }
      }

      for (const bid of q.academic?.boardIds || []) {
        const bidStr = bid.toString();
        rawLegacyExamIds.push(bidStr);
        const ex = examById.get(bidStr);
        if (ex?.code) {
          linkedExamCodes.add(ex.code.toUpperCase());
        } else {
          recordUnresolved(
            q._id,
            "UNKNOWN_EXAM_REFERENCE",
            `academic.boardIds contains unknown Exam ID ${bidStr}`
          );
        }
      }

      if (q.source?.examCode) {
        const normalizedSrc = String(q.source.examCode)
          .trim()
          .toUpperCase()
          .replace(/[\s-]+/g, "_");
        if (examByCode.has(normalizedSrc)) {
          linkedExamCodes.add(normalizedSrc);
        } else {
          recordUnresolved(
            q._id,
            "UNKNOWN_EXAM_REFERENCE",
            `source.examCode '${q.source.examCode}' does not match any Exam record`
          );
        }
      }

      let mappedAny = false;

      // 1. Explicit Board Curriculum Mappings (only when exam tag clearly identifies board + class)
      const targetBoardClasses = new Set();
      for (const code of linkedExamCodes) {
        const bcKey = parseBoardClassFromExamCode(code, knownBoardCodes, knownClassCodes);
        if (bcKey) targetBoardClasses.add(bcKey);
      }

      for (const bcKey of targetBoardClasses) {
        const ver = versionByBoardClass.get(bcKey);
        if (!ver) {
          stats.skippedCount += 1;
          recordUnresolved(
            q._id,
            "NO_PUBLISHED_CURRICULUM_VERSION",
            `No PUBLISHED curriculum version found for ${bcKey} in default session`
          );
          continue;
        }
        if (!q.chapterId) {
          stats.skippedCount += 1;
          recordUnresolved(
            q._id,
            "MISSING_LEGACY_CHAPTER_ID",
            `Question has no legacy chapterId for ${bcKey}`
          );
          continue;
        }

        const cc = currChapterLookup.get(`${ver._id.toString()}::${q.chapterId.toString()}`);
        if (!cc) {
          stats.skippedCount += 1;
          recordUnresolved(
            q._id,
            "NO_MATCHING_CURRICULUM_CHAPTER",
            `No active CurriculumChapter linked to legacyChapterId=${q.chapterId} in ${bcKey}`
          );
          continue;
        }

        stats.eligibleForCurriculumMapping += 1;

        const filter = {
          questionId: q._id,
          curriculumVersionId: ver._id,
          curriculumChapterId: cc._id,
          topicSlug: String(q.topicSlug || "").trim().toLowerCase(),
        };

        // Never overwrite or downgrade any existing (verified/manual/archived) mapping on rerun
        const exists = await QuestionCurriculumMapping.exists(filter);
        if (exists) {
          stats.curriculumMappingsAlreadyExisted += 1;
          mappedAny = true;
        } else {
          if (!dryRun) {
            await QuestionCurriculumMapping.create({
              ...filter,
              curriculumSubjectId: cc.curriculumSubjectId,
              mappingStatus: MAPPING_STATUSES.ACTIVE,
              verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
              verifiedBy: null,
              verifiedAt: null,
              rejectedBy: null,
              rejectedAt: null,
              mappingSource: "MIGRATION",
              notes: `Auto-migrated from legacy ${bcKey} (legacySubjectId=${q.subjectId || "none"}, legacyChapterId=${q.chapterId}); pending authorized verification.`,
            });
          }
          stats.curriculumMappingsCreated += 1;
          mappedAny = true;
        }
      }

      // 2. Explicit Exam Mappings (Competitive + Board Exams + Past Papers)
      for (const code of linkedExamCodes) {
        const examDoc = examByCode.get(code);
        if (!examDoc) continue;

        stats.eligibleForExamMapping += 1;

        const isCompetitive =
          COMPETITIVE_CODES.has(code) || examDoc.examType === EXAM_TYPES.COMPETITIVE;
        const role = isCompetitive
          ? QUESTION_EXAM_ROLES.COMPETITIVE_TAG
          : QUESTION_EXAM_ROLES.SYLLABUS_ELIGIBLE;

        const examFilter = {
          questionId: q._id,
          examId: examDoc._id,
          role,
          examYear: null,
          paperCode: "",
          shift: "",
        };

        // Never overwrite or downgrade existing verified/manual/archived exam mappings
        const exists = await QuestionExamMapping.exists(examFilter);
        if (exists) {
          stats.examMappingsAlreadyExisted += 1;
          mappedAny = true;
        } else {
          if (!dryRun) {
            await QuestionExamMapping.create({
              ...examFilter,
              mappingSource: "MIGRATION",
              status: MAPPING_STATUSES.ACTIVE,
              verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
              verifiedBy: null,
              verifiedAt: null,
              rejectedBy: null,
              rejectedAt: null,
              notes: `Auto-migrated from legacy exam tag (${code}; legacyExamIds=[${rawLegacyExamIds.join(",")}]${q.source?.examCode ? `; source.examCode=${q.source.examCode}` : ""}); pending authorized verification.`,
            });
          }
          stats.examMappingsCreated += 1;
          mappedAny = true;
        }

        // If marked as PYQ with a valid explicit year, also record an UNVERIFIED PAST_PAPER occurrence
        if (q.source?.isPyq && q.source?.year !== undefined && q.source?.year !== null) {
          const parsedYear = Number(q.source.year);
          if (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > 2100) {
            stats.skippedCount += 1;
            recordUnresolved(
              q._id,
              "INVALID_PYQ_YEAR",
              `Invalid source.year '${q.source.year}' for exam ${code}`
            );
            continue;
          }

          const pyqFilter = {
            questionId: q._id,
            examId: examDoc._id,
            role: QUESTION_EXAM_ROLES.PAST_PAPER,
            examYear: parsedYear,
            paperCode: "",
            shift: String(q.source.shift || "").trim(),
          };
          const pyqExists = await QuestionExamMapping.exists(pyqFilter);
          if (pyqExists) {
            stats.examMappingsAlreadyExisted += 1;
          } else {
            if (!dryRun) {
              await QuestionExamMapping.create({
                ...pyqFilter,
                sourceReference: q.source.reference || "",
                mappingSource: "MIGRATION",
                status: MAPPING_STATUSES.ACTIVE,
                verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
                verifiedBy: null,
                verifiedAt: null,
                rejectedBy: null,
                rejectedAt: null,
                notes: `Auto-migrated PYQ occurrence (${code} ${parsedYear}${pyqFilter.shift ? ` ${pyqFilter.shift}` : ""}); pending authorized verification.`,
              });
            }
            stats.examMappingsCreated += 1;
          }
        }
      }

      // 3. Ambiguous / untagged questions: NEVER guess! Flag for admin review.
      if (!mappedAny) {
        stats.flaggedNeedsReview += 1;
        recordUnresolved(
          q._id,
          "UNTAGGED_ACADEMIC_QUESTION",
          "No resolvable legacy exam/board mapping found; requires manual admin mapping"
        );
        if (stats.sampleNeedsReviewIds.length < 25) {
          stats.sampleNeedsReviewIds.push(q._id.toString());
        }
      }
    } catch (err) {
      stats.failedCount += 1;
      if (stats.sampleFailures.length < 25) {
        stats.sampleFailures.push({
          questionId: q._id.toString(),
          error: err?.message || "Unknown migration error",
        });
      }
    }
  }

  return stats;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dryRun = process.argv.includes("--dry-run");
  (async () => {
    try {
      await connectDatabase();
      const report = await migrateQuestionBankToCurriculumMappings({ dryRun });
      logger.info(report, "Curriculum question bank migration report");
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(report, null, 2));
      if (report.failedCount > 0) {
        logger.error(
          { failedCount: report.failedCount },
          "Curriculum question bank migration completed with failures"
        );
        process.exitCode = 1;
      }
    } catch (err) {
      logger.error({ err }, "Curriculum question bank migration failed");
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
