import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { logger } from "../../config/logger.js";
import { Board } from "../../models/board.model.js";
import { GradeClass } from "../../models/grade-class.model.js";
import { AcademicSession } from "../../models/academic-session.model.js";
import { CurriculumVersion } from "../../models/curriculum-version.model.js";
import { CurriculumSubject } from "../../models/curriculum-subject.model.js";
import { CurriculumChapter } from "../../models/curriculum-chapter.model.js";
import { Subject } from "../../models/subject.model.js";
import { Chapter } from "../../models/chapter.model.js";
import { Exam } from "../../models/exam.model.js";
import {
  BOARD_TYPES,
  BOARD_STATUSES,
  ACADEMIC_SESSION_STATUSES,
  CURRICULUM_VERSION_STATUSES,
  VERIFICATION_STATUSES,
  SUBJECT_CATEGORIES,
  EXAM_TYPES,
} from "../../constants/curriculum.constants.js";
import { slugify } from "../../utils/sanitize.js";

const BOARD_SEEDS = [
  {
    name: "West Bengal Board of Secondary Education",
    shortName: "WBBSE",
    code: "WBBSE",
    country: "India",
    state: "West Bengal",
    boardType: BOARD_TYPES.STATE,
    websiteUrl: "https://wbbse.wb.gov.in",
    description: "Secondary education board (Madhyamik Pariksha, Classes 6-10) in West Bengal.",
  },
  {
    name: "West Bengal Council of Higher Secondary Education",
    shortName: "WBCHSE",
    code: "WBCHSE",
    country: "India",
    state: "West Bengal",
    boardType: BOARD_TYPES.STATE,
    websiteUrl: "https://wbchse.wb.gov.in",
    description: "Higher Secondary education council (Classes 11-12 Semester System) in West Bengal.",
  },
  {
    name: "Central Board of Secondary Education",
    shortName: "CBSE",
    code: "CBSE",
    country: "India",
    state: null,
    boardType: BOARD_TYPES.NATIONAL,
    websiteUrl: "https://www.cbse.gov.in",
    description: "National education board in India (NCERT-aligned curriculum, Classes 6-12).",
  },
  {
    name: "Council for the Indian School Certificate Examinations",
    shortName: "CISCE (ICSE/ISC)",
    code: "CISCE",
    country: "India",
    state: null,
    boardType: BOARD_TYPES.NATIONAL,
    websiteUrl: "https://cisce.org",
    description: "National board conducting ICSE (Class 10) and ISC (Class 12) examinations.",
  },
];

const CLASS_SEEDS = [6, 7, 8, 9, 10, 11, 12].map((lvl) => ({
  name: `Class ${lvl}`,
  code: String(lvl),
  level: lvl,
  description: `Grade ${lvl} standard curriculum level`,
  status: BOARD_STATUSES.ACTIVE,
}));

const SESSION_SEEDS = [
  {
    name: "2026-27",
    code: "2026_27",
    startDate: new Date("2026-04-01T00:00:00.000Z"),
    endDate: new Date("2027-03-31T23:59:59.999Z"),
    status: ACADEMIC_SESSION_STATUSES.ACTIVE,
    isDefault: true,
    notes: "Primary active academic session",
  },
];

const ACADEMIC_SUBJECT_CODES = new Set(["PHY", "CHEM", "MATH", "BIO", "ENG", "BEN", "CS"]);

const seedVersionFromLegacyCatalogue = async ({
  boardDoc,
  classDoc,
  sessionDoc,
  classCode,
  versionLabel,
  legacySubjects,
  legacyChaptersBySubjectId,
}) => {
  let version = await CurriculumVersion.findOne({
    boardId: boardDoc._id,
    classId: classDoc._id,
    academicSessionId: sessionDoc._id,
    version: 1,
  });

  if (!version) {
    // Keep legacy-derived curricula in DRAFT until board-specific chapters and official
    // syllabus source documents are independently verified and published by an admin.
    version = await CurriculumVersion.create({
      boardId: boardDoc._id,
      classId: classDoc._id,
      academicSessionId: sessionDoc._id,
      version: 1,
      versionLabel,
      effectiveFrom: sessionDoc.startDate,
      effectiveTo: sessionDoc.endDate,
      status: CURRICULUM_VERSION_STATUSES.DRAFT,
      sourceReferences: [
        {
          title: `${boardDoc.shortName || boardDoc.code} Class ${classCode} Official Syllabus (Pending Verification)`,
          url: boardDoc.websiteUrl || "",
          issuingAuthority: boardDoc.name,
          sourceType: "SYLLABUS",
          verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
          notes:
            "Seeded from shared legacy Class 11-12 catalogue. Verify board-specific subjects/chapters against the official syllabus document and attach circular/PDF metadata before publishing.",
        },
      ],
      changeSummary:
        "Draft baseline curriculum seeded from shared legacy Class 11-12 catalogue; requires board-specific official syllabus verification before publishing.",
      publishedAt: null,
    });
  }

  let subjectsUpserted = 0;
  let chaptersUpserted = 0;

  for (let sIdx = 0; sIdx < legacySubjects.length; sIdx += 1) {
    const sub = legacySubjects[sIdx];
    const chaptersForClass = (legacyChaptersBySubjectId.get(sub._id.toString()) || []).filter(
      (ch) => Array.isArray(ch.classLevels) && ch.classLevels.includes(classCode)
    );
    if (chaptersForClass.length === 0) continue;

    const category =
      sub.code === "ENG" || sub.code === "BEN"
        ? SUBJECT_CATEGORIES.LANGUAGE
        : SUBJECT_CATEGORIES.COMPULSORY;

    const currSub = await CurriculumSubject.findOneAndUpdate(
      { curriculumVersionId: version._id, slug: sub.slug },
      {
        $setOnInsert: {
          curriculumVersionId: version._id,
          subjectId: sub._id,
          name: sub.name,
          code: sub.code,
          slug: sub.slug,
          category,
          order: sIdx + 1,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    subjectsUpserted += 1;

    for (const ch of chaptersForClass) {
      await CurriculumChapter.findOneAndUpdate(
        {
          curriculumVersionId: version._id,
          curriculumSubjectId: currSub._id,
          slug: ch.slug,
        },
        {
          $setOnInsert: {
            curriculumVersionId: version._id,
            curriculumSubjectId: currSub._id,
            legacyChapterId: ch._id,
            canonicalKey: ch.slug,
            title: ch.title,
            slug: ch.slug,
            order: ch.order ?? 0,
            term: boardDoc.code === "WBCHSE" ? ch.term || null : null,
            topics: (ch.topics || []).map((t, idx) => ({
              title: t.title,
              slug: t.slug || slugify(t.title),
              order: idx + 1,
            })),
            isActive: true,
          },
        },
        { upsert: true }
      );
      chaptersUpserted += 1;
    }
  }

  return { version, subjectsUpserted, chaptersUpserted };
};

export const seedCurriculumBaseline = async () => {
  const boardMap = new Map();
  for (const b of BOARD_SEEDS) {
    const doc = await Board.findOneAndUpdate(
      { code: b.code },
      { $setOnInsert: b },
      { upsert: true, returnDocument: "after" }
    );
    boardMap.set(b.code, doc);
  }

  const classMap = new Map();
  for (const c of CLASS_SEEDS) {
    const doc = await GradeClass.findOneAndUpdate(
      { code: c.code },
      { $setOnInsert: c },
      { upsert: true, returnDocument: "after" }
    );
    classMap.set(c.code, doc);
  }

  const sessionMap = new Map();
  for (const s of SESSION_SEEDS) {
    const doc = await AcademicSession.findOneAndUpdate(
      { code: s.code },
      { $setOnInsert: s },
      { upsert: true, returnDocument: "after" }
    );
    sessionMap.set(s.code, doc);
  }

  // Enrich existing Exam documents with examType, boardId, and isCurriculumBound non-destructively
  const examUpdates = [
    { code: "WBCHSE_11", examType: EXAM_TYPES.BOARD_EXAM, boardId: boardMap.get("WBCHSE")?._id, isCurriculumBound: true },
    { code: "WBCHSE_12", examType: EXAM_TYPES.BOARD_EXAM, boardId: boardMap.get("WBCHSE")?._id, isCurriculumBound: true },
    { code: "CBSE_12", examType: EXAM_TYPES.BOARD_EXAM, boardId: boardMap.get("CBSE")?._id, isCurriculumBound: true },
    { code: "JEE_MAIN", examType: EXAM_TYPES.COMPETITIVE, boardId: null, isCurriculumBound: false },
    { code: "JEE_ADV", examType: EXAM_TYPES.COMPETITIVE, boardId: null, isCurriculumBound: false },
    { code: "WBJEE", examType: EXAM_TYPES.COMPETITIVE, boardId: null, isCurriculumBound: false },
    { code: "NEET_UG", examType: EXAM_TYPES.COMPETITIVE, boardId: null, isCurriculumBound: false },
    { code: "FUN_QUIZ", examType: EXAM_TYPES.OTHER, boardId: null, isCurriculumBound: false },
  ];

  for (const eu of examUpdates) {
    await Exam.updateOne(
      { code: eu.code },
      { $set: { examType: eu.examType, boardId: eu.boardId, isCurriculumBound: eu.isCurriculumBound } }
    );
  }

  // Seed initial DRAFT v1 curriculum versions for existing Class 11-12 legacy syllabuses
  // (never auto-published until independently verified against official board documents)
  const defaultSession = sessionMap.get("2026_27");
  const legacySubjects = await Subject.find({
    code: { $in: [...ACADEMIC_SUBJECT_CODES] },
    isActive: true,
  })
    .sort({ name: 1 })
    .lean();

  const legacyChapters = await Chapter.find({ isActive: true })
    .sort({ order: 1 })
    .lean();

  const legacyChaptersBySubjectId = new Map();
  for (const ch of legacyChapters) {
    const sid = ch.subjectId.toString();
    if (!legacyChaptersBySubjectId.has(sid)) legacyChaptersBySubjectId.set(sid, []);
    legacyChaptersBySubjectId.get(sid).push(ch);
  }

  const versionTargets = [
    {
      boardCode: "WBCHSE",
      classCode: "11",
      versionLabel: "WBCHSE Class 11 (2026-27) v1 [Legacy Draft]",
    },
    {
      boardCode: "WBCHSE",
      classCode: "12",
      versionLabel: "WBCHSE Class 12 (2026-27) v1 [Legacy Draft]",
    },
    {
      boardCode: "CBSE",
      classCode: "12",
      versionLabel: "CBSE Class 12 (2026-27) v1 [Legacy Draft]",
    },
  ];

  let versionsSeeded = 0;
  let curriculumSubjectsSeeded = 0;
  let curriculumChaptersSeeded = 0;

  if (legacySubjects.length > 0 && defaultSession) {
    for (const vt of versionTargets) {
      const boardDoc = boardMap.get(vt.boardCode);
      const classDoc = classMap.get(vt.classCode);
      if (!boardDoc || !classDoc) continue;
      const res = await seedVersionFromLegacyCatalogue({
        boardDoc,
        classDoc,
        sessionDoc: defaultSession,
        classCode: vt.classCode,
        versionLabel: vt.versionLabel,
        legacySubjects,
        legacyChaptersBySubjectId,
      });
      versionsSeeded += 1;
      curriculumSubjectsSeeded += res.subjectsUpserted;
      curriculumChaptersSeeded += res.chaptersUpserted;
    }
  }

  // Safe Class 10 DRAFT scaffolding (zero invented chapters; never auto-published empty)
  let draftClass10Scaffolded = 0;
  const class10Doc = classMap.get("10");
  if (class10Doc && defaultSession) {
    const class10DraftTargets = [
      {
        boardCode: "WBBSE",
        versionLabel: "WBBSE Class 10 Madhyamik (2026-27) v1 [Draft]",
        sourceUrl: "https://wbbse.wb.gov.in",
        issuingAuthority: "West Bengal Board of Secondary Education",
      },
      {
        boardCode: "CBSE",
        versionLabel: "CBSE Class 10 (2026-27) v1 [Draft]",
        sourceUrl: "https://cbseacademic.nic.in",
        issuingAuthority: "Central Board of Secondary Education",
      },
    ];

    for (const target of class10DraftTargets) {
      const boardDoc = boardMap.get(target.boardCode);
      if (!boardDoc) continue;
      const existingDraft = await CurriculumVersion.findOne({
        boardId: boardDoc._id,
        classId: class10Doc._id,
        academicSessionId: defaultSession._id,
        version: 1,
      }).lean();
      if (!existingDraft) {
        await CurriculumVersion.create({
          boardId: boardDoc._id,
          classId: class10Doc._id,
          academicSessionId: defaultSession._id,
          version: 1,
          versionLabel: target.versionLabel,
          effectiveFrom: defaultSession.startDate,
          effectiveTo: defaultSession.endDate,
          status: CURRICULUM_VERSION_STATUSES.DRAFT,
          sourceReferences: [
            {
              title: `${target.boardCode} Class 10 Official Syllabus Portal (Pending Document Verification)`,
              url: target.sourceUrl,
              issuingAuthority: target.issuingAuthority,
              sourceType: "SYLLABUS",
              verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
              notes: "Draft scaffolding — attach verified official syllabus PDF/circular and add subjects/chapters before publishing.",
            },
          ],
          changeSummary:
            "Draft scaffolding created by baseline seed. Official Class 10 subjects and chapters must be added and verified by an admin before publishing.",
          publishedAt: null,
        });
        draftClass10Scaffolded += 1;
      }
    }
  }

  return {
    boardsSeeded: boardMap.size,
    classesSeeded: classMap.size,
    sessionsSeeded: sessionMap.size,
    versionsSeeded,
    draftClass10Scaffolded,
    curriculumSubjectsSeeded,
    curriculumChaptersSeeded,
  };
};

const isDirectRun = process.argv[1] && [process.argv[1], (() => { try { return realpathSync(process.argv[1]); } catch { return process.argv[1]; } })()].some((p) => import.meta.url === pathToFileURL(p).href);
if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase();
      const result = await seedCurriculumBaseline();
      logger.info(result, "Curriculum baseline seed completed");
    } catch (err) {
      logger.error({ err }, "Curriculum baseline seed failed");
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
