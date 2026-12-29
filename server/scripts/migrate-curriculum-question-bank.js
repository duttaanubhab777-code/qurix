/**
 * Idempotent, Non-Destructive Migration Script:
 * Migrates existing Academic Questions (200+ in Central Question Bank) into
 * QuestionCurriculumMapping and QuestionExamMapping without duplicating questions
 * or modifying/deleting legacy fields.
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
} from "../src/constants/curriculum.constants.js";

const COMPETITIVE_CODES = new Set(["JEE_MAIN", "JEE_ADV", "WBJEE", "NEET_UG"]);

export const migrateQuestionBankToCurriculumMappings = async ({ dryRun = false } = {}) => {
  if (!dryRun) {
    await seedCurriculumBaseline();
  }

  const [boards, classes, defaultSession, exams, publishedVersions] = await Promise.all([
    Board.find().lean(),
    GradeClass.find().lean(),
    AcademicSession.findOne({ isDefault: true }).lean(),
    Exam.find().lean(),
    CurriculumVersion.find({ status: CURRICULUM_VERSION_STATUSES.PUBLISHED }).lean(),
  ]);

  const boardCodeById = new Map(boards.map((b) => [b._id.toString(), b.code]));
  const classCodeById = new Map(classes.map((c) => [c._id.toString(), c.code]));
  const examById = new Map(exams.map((e) => [e._id.toString(), e]));
  const examByCode = new Map(exams.map((e) => [e.code.toUpperCase(), e]));

  // Map "(BOARD_CODE::CLASS_CODE)" -> CurriculumVersion
  const versionByBoardClass = new Map();
  for (const v of publishedVersions) {
    if (defaultSession && v.academicSessionId.toString() !== defaultSession._id.toString()) {
      continue;
    }
    const bCode = boardCodeById.get(v.boardId.toString());
    const cCode = classCodeById.get(v.classId.toString());
    if (bCode && cCode) {
      versionByBoardClass.set(`${bCode}::${cCode}`, v);
    }
  }

  // Index CurriculumChapters by "(curriculumVersionId::legacyChapterId)"
  const allCurrChapters = await CurriculumChapter.find({ legacyChapterId: { $ne: null } }).lean();
  const currChapterLookup = new Map();
  for (const cc of allCurrChapters) {
    currChapterLookup.set(
      `${cc.curriculumVersionId.toString()}::${cc.legacyChapterId.toString()}`,
      cc
    );
  }

  const stats = {
    dryRun,
    totalAcademicScanned: 0,
    totalNonAcademicPreserved: await Question.countDocuments({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
    }),
    curriculumMappingsCreated: 0,
    curriculumMappingsAlreadyExisted: 0,
    examMappingsCreated: 0,
    examMappingsAlreadyExisted: 0,
    flaggedNeedsReview: 0,
    sampleNeedsReviewIds: [],
  };

  const cursor = Question.find({ domain: QUESTION_DOMAINS.ACADEMIC })
    .select("_id subjectId chapterId topicSlug academic source")
    .lean()
    .cursor({ batchSize: 100 });

  for await (const q of cursor) {
    stats.totalAcademicScanned += 1;

    const linkedExamCodes = new Set();
    for (const eid of q.academic?.examIds || []) {
      const ex = examById.get(eid.toString());
      if (ex?.code) linkedExamCodes.add(ex.code.toUpperCase());
    }
    for (const bid of q.academic?.boardIds || []) {
      const ex = examById.get(bid.toString());
      if (ex?.code) linkedExamCodes.add(ex.code.toUpperCase());
    }
    if (q.source?.examCode) {
      const normalizedSrc = String(q.source.examCode).trim().toUpperCase().replace(/[\s-]+/g, "_");
      if (examByCode.has(normalizedSrc)) linkedExamCodes.add(normalizedSrc);
    }

    let mappedAny = false;

    // 1. Explicit Board Curriculum Mappings (only when exam tag clearly identifies board + class)
    const targetBoardClasses = [];
    if (linkedExamCodes.has("WBCHSE_11")) targetBoardClasses.push("WBCHSE::11");
    if (linkedExamCodes.has("WBCHSE_12")) targetBoardClasses.push("WBCHSE::12");
    if (linkedExamCodes.has("CBSE_12")) targetBoardClasses.push("CBSE::12");

    for (const bcKey of targetBoardClasses) {
      const ver = versionByBoardClass.get(bcKey);
      if (!ver || !q.chapterId) continue;
      const cc = currChapterLookup.get(`${ver._id.toString()}::${q.chapterId.toString()}`);
      if (!cc) continue;

      const filter = {
        questionId: q._id,
        curriculumVersionId: ver._id,
        curriculumChapterId: cc._id,
        topicSlug: String(q.topicSlug || "").trim().toLowerCase(),
      };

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
            verificationStatus: VERIFICATION_STATUSES.VERIFIED,
            mappingSource: "MIGRATION",
            notes: `Auto-migrated from legacy ${bcKey} chapter link`,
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

      const role = COMPETITIVE_CODES.has(code)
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

      const exists = await QuestionExamMapping.exists(examFilter);
      if (exists) {
        stats.examMappingsAlreadyExisted += 1;
        mappedAny = true;
      } else {
        if (!dryRun) {
          await QuestionExamMapping.create({
            ...examFilter,
            status: MAPPING_STATUSES.ACTIVE,
            verificationStatus: VERIFICATION_STATUSES.VERIFIED,
            notes: "Auto-migrated from legacy question exam tag",
          });
        }
        stats.examMappingsCreated += 1;
        mappedAny = true;
      }

      // If marked as PYQ with an explicit year, also record a PAST_PAPER occurrence
      if (q.source?.isPyq && q.source?.year) {
        const pyqFilter = {
          questionId: q._id,
          examId: examDoc._id,
          role: QUESTION_EXAM_ROLES.PAST_PAPER,
          examYear: Number(q.source.year),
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
              status: MAPPING_STATUSES.ACTIVE,
              verificationStatus: VERIFICATION_STATUSES.VERIFIED,
              notes: "Auto-migrated PYQ occurrence",
            });
          }
          stats.examMappingsCreated += 1;
        }
      }
    }

    // 3. Ambiguous / untagged questions: NEVER guess! Flag for admin review.
    if (!mappedAny) {
      stats.flaggedNeedsReview += 1;
      if (stats.sampleNeedsReviewIds.length < 25) {
        stats.sampleNeedsReviewIds.push(q._id.toString());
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
    } catch (err) {
      logger.error({ err }, "Curriculum question bank migration failed");
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
