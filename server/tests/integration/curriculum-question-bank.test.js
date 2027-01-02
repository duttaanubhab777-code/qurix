import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Exam } from "../../src/models/exam.model.js";
import { Blueprint } from "../../src/models/blueprint.model.js";
import { Board } from "../../src/models/board.model.js";
import { GradeClass } from "../../src/models/grade-class.model.js";
import { CurriculumVersion } from "../../src/models/curriculum-version.model.js";
import { CurriculumSubject } from "../../src/models/curriculum-subject.model.js";
import { CurriculumChapter } from "../../src/models/curriculum-chapter.model.js";
import { QuestionCurriculumMapping } from "../../src/models/question-curriculum-mapping.model.js";
import { QuestionExamMapping } from "../../src/models/question-exam-mapping.model.js";
import { AcademicQuestion, Question } from "../../src/models/question.model.js";
import { seedCurriculumBaseline } from "../../src/database/seeds/curriculum.seed.js";
import { migrateQuestionBankToCurriculumMappings } from "../../scripts/migrate-curriculum-question-bank.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { EXAM_CATEGORIES } from "../../src/constants/exam.constants.js";
import { BLUEPRINT_STATUSES } from "../../src/constants/pattern.constants.js";
import {
  CURRICULUM_VERSION_STATUSES,
  MAPPING_STATUSES,
  VERIFICATION_STATUSES,
  QUESTION_EXAM_ROLES,
} from "../../src/constants/curriculum.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";

const OFFICIAL_SOURCE_REF = {
  title: "Official Syllabus Notification 2026-27",
  url: "https://wbbse.wb.gov.in/syllabus-2026-27.pdf",
  issuingAuthority: "West Bengal Board of Secondary Education",
  sourceType: "SYLLABUS",
  documentCode: "WBBSE/SYL/2026/01",
  verificationStatus: "VERIFIED",
};

describe("Multi-Board Curriculum, Version Lifecycle & Central Question Bank", () => {
  let admin;
  let teacher;
  let student;
  let subject;
  let chapter;
  let jeeExam;
  let wbchse12Exam;

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
    teacher = await createAuthenticatedUser({ role: ROLES.TEACHER });
    student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    subject = await Subject.create({ name: "Physics", slug: "physics", code: "PHY" });
    chapter = await Chapter.create({
      subjectId: subject._id,
      title: "Light and Optics",
      slug: "light-and-optics",
      classLevels: ["10", "12"],
      order: 1,
    });
    jeeExam = await Exam.create({
      name: "JEE Main",
      code: "JEE_MAIN",
      category: EXAM_CATEGORIES.COMPETITIVE,
      isCurriculumBound: false,
    });
    wbchse12Exam = await Exam.create({
      name: "WBCHSE Class 12",
      code: "WBCHSE_12",
      category: EXAM_CATEGORIES.BOARD,
      isCurriculumBound: true,
    });
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  const createCanonicalQuestion = (idx = 1, overrides = {}) =>
    AcademicQuestion.create({
      domain: QUESTION_DOMAINS.ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.MEDIUM,
      language: LANGUAGES.EN,
      subjectId: subject._id,
      chapterId: chapter._id,
      content: { text: `Canonical Optics Question #${idx}` },
      options: [
        { key: "A", content: { text: "Option A" } },
        { key: "B", content: { text: "Option B" } },
      ],
      answer: { correctOptions: ["A"] },
      marks: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
      status: QUESTION_STATUSES.APPROVED,
      createdBy: admin.user._id,
      ...overrides,
    });

  it("enforces RBAC, URL validation, publish readiness gates, immutable post-publish lifecycle, and student isolation", async () => {
    const forbidden = await apiRequest()
      .post("/api/v1/curriculum/boards")
      .set("Authorization", student.authHeader)
      .send({ name: "WBBSE", code: "WBBSE", boardType: "STATE" });
    expect(forbidden.status).toBe(403);

    // Reject unsafe URL scheme on board creation
    const badBoardUrl = await apiRequest()
      .post("/api/v1/curriculum/boards")
      .set("Authorization", admin.authHeader)
      .send({
        name: "Unsafe Board",
        code: "UNSAFE",
        boardType: "STATE",
        websiteUrl: "javascript:alert(1)",
      });
    expect(badBoardUrl.status).toBe(400);

    const bRes = await apiRequest()
      .post("/api/v1/curriculum/boards")
      .set("Authorization", admin.authHeader)
      .send({
        name: "West Bengal Board of Secondary Education",
        shortName: "WBBSE",
        code: "WBBSE",
        state: "West Bengal",
        boardType: "STATE",
        websiteUrl: "https://wbbse.wb.gov.in",
      });
    expect(bRes.status).toBe(201);
    const boardId = bRes.body.data.board._id;

    // Duplicate board code rejected
    const dupBoard = await apiRequest()
      .post("/api/v1/curriculum/boards")
      .set("Authorization", admin.authHeader)
      .send({ name: "Duplicate", code: "WBBSE", boardType: "STATE" });
    expect(dupBoard.status).toBe(409);

    const cRes = await apiRequest()
      .post("/api/v1/curriculum/classes")
      .set("Authorization", admin.authHeader)
      .send({ name: "Class 10", code: "10", level: 10 });
    expect(cRes.status).toBe(201);
    const classId = cRes.body.data.gradeClass._id;

    const sRes = await apiRequest()
      .post("/api/v1/curriculum/sessions")
      .set("Authorization", admin.authHeader)
      .send({
        name: "2026-27",
        code: "2026_27",
        startDate: "2026-04-01",
        endDate: "2027-03-31",
        isDefault: true,
      });
    expect(sRes.status).toBe(201);
    const sessionId = sRes.body.data.session._id;

    // Reject unsafe source reference URL
    const badSourceVer = await apiRequest()
      .post("/api/v1/curriculum/versions")
      .set("Authorization", admin.authHeader)
      .send({
        boardId,
        classId,
        academicSessionId: sessionId,
        sourceReferences: [{ title: "XSS", url: "javascript:alert(1)" }],
      });
    expect(badSourceVer.status).toBe(400);

    // Create draft v1
    const v1Res = await apiRequest()
      .post("/api/v1/curriculum/versions")
      .set("Authorization", admin.authHeader)
      .send({ boardId, classId, academicSessionId: sessionId, version: 1 });
    expect(v1Res.status).toBe(201);
    expect(v1Res.body.data.version.status).toBe("DRAFT");
    const v1Id = v1Res.body.data.version._id;

    // Duplicate v1 rejected
    const dupV1 = await apiRequest()
      .post("/api/v1/curriculum/versions")
      .set("Authorization", admin.authHeader)
      .send({ boardId, classId, academicSessionId: sessionId, version: 1 });
    expect(dupV1.status).toBe(409);

    // Publishing an empty draft without subjects/chapters/source references MUST fail
    const emptyPub = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v1Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "PUBLISHED" });
    expect(emptyPub.status).toBe(400);

    // Add subject, chapter, and official source reference
    const subRes = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v1Id}/subjects`)
      .set("Authorization", admin.authHeader)
      .send({ name: "Physical Science", code: "PHSC" });
    expect(subRes.status).toBe(201);

    const chRes = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v1Id}/chapters`)
      .set("Authorization", admin.authHeader)
      .send({
        curriculumSubjectId: subRes.body.data.subject._id,
        title: "Light",
        topics: [{ title: "Reflection", slug: "reflection", order: 1 }],
      });
    expect(chRes.status).toBe(201);

    // Still fails without sourceReferences
    const noSourcePub = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v1Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "PUBLISHED" });
    expect(noSourcePub.status).toBe(400);

    const attachRef = await apiRequest()
      .patch(`/api/v1/curriculum/versions/${v1Id}`)
      .set("Authorization", admin.authHeader)
      .send({ sourceReferences: [OFFICIAL_SOURCE_REF] });
    expect(attachRef.status).toBe(200);

    // Draft is hidden from students (even with includeArchived=true)
    const studentListDraft = await apiRequest()
      .get("/api/v1/curriculum/versions?includeArchived=true")
      .set("Authorization", student.authHeader);
    expect(studentListDraft.status).toBe(200);
    expect(studentListDraft.body.data.versions.length).toBe(0);

    // Submit for review -> Publish v1
    const reviewV1 = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v1Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "UNDER_REVIEW" });
    expect(reviewV1.status).toBe(200);

    const pubV1 = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v1Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "PUBLISHED" });
    expect(pubV1.status).toBe(200);
    expect(pubV1.body.data.version.status).toBe("PUBLISHED");

    const studentListPub = await apiRequest()
      .get("/api/v1/curriculum/versions")
      .set("Authorization", student.authHeader);
    expect(studentListPub.body.data.versions.length).toBe(1);

    // Editing a published version is blocked
    const editPub = await apiRequest()
      .patch(`/api/v1/curriculum/versions/${v1Id}`)
      .set("Authorization", admin.authHeader)
      .send({ changeSummary: "Silent edit attempt" });
    expect(editPub.status).toBe(400);

    // Clone v1 -> v2, publish v2 -> v1 becomes SUPERSEDED (preserved, hidden from students)
    const v2Res = await apiRequest()
      .post("/api/v1/curriculum/versions")
      .set("Authorization", admin.authHeader)
      .send({ boardId, classId, academicSessionId: sessionId, cloneFromVersionId: v1Id });
    expect(v2Res.status).toBe(201);
    const v2Id = v2Res.body.data.version._id;

    const pubV2 = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v2Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "PUBLISHED" });
    expect(pubV2.status).toBe(200);

    const oldV1Detail = await apiRequest()
      .get(`/api/v1/curriculum/versions/${v1Id}`)
      .set("Authorization", admin.authHeader);
    expect(oldV1Detail.status).toBe(200);
    expect(oldV1Detail.body.data.version.status).toBe("SUPERSEDED");

    // Student cannot see superseded v1 even with includeArchived=true
    const studentVersionsAfter = await apiRequest()
      .get("/api/v1/curriculum/versions?includeArchived=true")
      .set("Authorization", student.authHeader);
    expect(studentVersionsAfter.body.data.versions).toHaveLength(1);
    expect(studentVersionsAfter.body.data.versions[0]._id).toBe(v2Id);

    // Archive v2, then verify previously published version CANNOT be moved back to DRAFT
    const archV2 = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v2Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "ARCHIVED" });
    expect(archV2.status).toBe(200);

    const revertPublished = await apiRequest()
      .post(`/api/v1/curriculum/versions/${v2Id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "DRAFT" });
    expect(revertPublished.status).toBe(400);
  });

  it("maps one canonical question to multiple boards without duplicating content, enforces verification permissions, blocks leaks, and supports competitive/PYQ tests", async () => {
    const q1 = await createCanonicalQuestion(1);
    const q2 = await createCanonicalQuestion(2);

    const wbbse = (
      await apiRequest()
        .post("/api/v1/curriculum/boards")
        .set("Authorization", admin.authHeader)
        .send({ name: "WBBSE", code: "WBBSE", boardType: "STATE" })
    ).body.data.board;

    const cbse = (
      await apiRequest()
        .post("/api/v1/curriculum/boards")
        .set("Authorization", admin.authHeader)
        .send({ name: "CBSE", code: "CBSE", boardType: "NATIONAL" })
    ).body.data.board;

    const cls10 = (
      await apiRequest()
        .post("/api/v1/curriculum/classes")
        .set("Authorization", admin.authHeader)
        .send({ name: "Class 10", code: "10", level: 10 })
    ).body.data.gradeClass;

    const session = (
      await apiRequest()
        .post("/api/v1/curriculum/sessions")
        .set("Authorization", admin.authHeader)
        .send({ name: "2026-27", code: "2026_27", startDate: "2026-04-01", endDate: "2027-03-31" })
    ).body.data.session;

    const wbbseVer = (
      await apiRequest()
        .post("/api/v1/curriculum/versions")
        .set("Authorization", admin.authHeader)
        .send({
          boardId: wbbse._id,
          classId: cls10._id,
          academicSessionId: session._id,
          sourceReferences: [OFFICIAL_SOURCE_REF],
        })
    ).body.data.version;

    const cbseVer = (
      await apiRequest()
        .post("/api/v1/curriculum/versions")
        .set("Authorization", admin.authHeader)
        .send({
          boardId: cbse._id,
          classId: cls10._id,
          academicSessionId: session._id,
          sourceReferences: [
            {
              ...OFFICIAL_SOURCE_REF,
              url: "https://cbseacademic.nic.in/curriculum_2026.pdf",
              issuingAuthority: "Central Board of Secondary Education",
            },
          ],
        })
    ).body.data.version;

    // Different subject names per board ("Physical Science" vs "Science")
    const wbbseSub = (
      await apiRequest()
        .post(`/api/v1/curriculum/versions/${wbbseVer._id}/subjects`)
        .set("Authorization", admin.authHeader)
        .send({ name: "Physical Science", code: "PHSC" })
    ).body.data.subject;

    const cbseSub = (
      await apiRequest()
        .post(`/api/v1/curriculum/versions/${cbseVer._id}/subjects`)
        .set("Authorization", admin.authHeader)
        .send({ name: "Science", code: "SCI" })
    ).body.data.subject;

    const wbbseCh = (
      await apiRequest()
        .post(`/api/v1/curriculum/versions/${wbbseVer._id}/chapters`)
        .set("Authorization", admin.authHeader)
        .send({ curriculumSubjectId: wbbseSub._id, title: "Light (WBBSE Ch 5)" })
    ).body.data.chapter;

    const cbseCh = (
      await apiRequest()
        .post(`/api/v1/curriculum/versions/${cbseVer._id}/chapters`)
        .set("Authorization", admin.authHeader)
        .send({ curriculumSubjectId: cbseSub._id, title: "Light - Reflection and Refraction" })
    ).body.data.chapter;

    // Reject cross-curriculum mismatch (CBSE chapter inside WBBSE version)
    const badMap = await apiRequest()
      .post("/api/v1/curriculum/mappings/questions")
      .set("Authorization", admin.authHeader)
      .send({
        questionId: q1._id,
        curriculumVersionId: wbbseVer._id,
        curriculumSubjectId: wbbseSub._id,
        curriculumChapterId: cbseCh._id,
      });
    expect(badMap.status).toBe(400);

    // Teacher (lacks QUESTION_MAP_VERIFY) CANNOT forge VERIFIED on create
    const teacherForged = await apiRequest()
      .post("/api/v1/curriculum/mappings/questions")
      .set("Authorization", teacher.authHeader)
      .send({
        questionId: q1._id,
        curriculumVersionId: wbbseVer._id,
        curriculumSubjectId: wbbseSub._id,
        curriculumChapterId: wbbseCh._id,
        verificationStatus: "VERIFIED",
      });
    expect(teacherForged.status).toBe(403);

    // Teacher CAN create UNVERIFIED mapping
    const teacherMap = await apiRequest()
      .post("/api/v1/curriculum/mappings/questions")
      .set("Authorization", teacher.authHeader)
      .send({
        questionId: q1._id,
        curriculumVersionId: wbbseVer._id,
        curriculumSubjectId: wbbseSub._id,
        curriculumChapterId: wbbseCh._id,
      });
    expect(teacherMap.status).toBe(201);
    expect(teacherMap.body.data.mapping.verificationStatus).toBe("UNVERIFIED");
    const wbbseMappingId = teacherMap.body.data.mapping._id;

    // Teacher CANNOT verify via PATCH
    const teacherVerifyAttempt = await apiRequest()
      .patch(`/api/v1/curriculum/mappings/questions/${wbbseMappingId}`)
      .set("Authorization", teacher.authHeader)
      .send({ verificationStatus: "VERIFIED" });
    expect(teacherVerifyAttempt.status).toBe(403);

    // Map q1 to CBSE as well (UNVERIFIED)
    const mapCbse = await apiRequest()
      .post("/api/v1/curriculum/mappings/questions")
      .set("Authorization", admin.authHeader)
      .send({
        questionId: q1._id,
        curriculumVersionId: cbseVer._id,
        curriculumSubjectId: cbseSub._id,
        curriculumChapterId: cbseCh._id,
      });
    expect(mapCbse.status).toBe(201);

    // Publish both versions
    expect(
      (
        await apiRequest()
          .post(`/api/v1/curriculum/versions/${wbbseVer._id}/status`)
          .set("Authorization", admin.authHeader)
          .send({ status: "PUBLISHED" })
      ).status
    ).toBe(200);
    expect(
      (
        await apiRequest()
          .post(`/api/v1/curriculum/versions/${cbseVer._id}/status`)
          .set("Authorization", admin.authHeader)
          .send({ status: "PUBLISHED" })
      ).status
    ).toBe(200);

    // Student test generation MUST exclude UNVERIFIED mappings
    const unverifiedTestRes = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        curriculumVersionId: wbbseVer._id,
        curriculumChapterIds: [wbbseCh._id],
        questionCount: 1,
        language: "EN",
      });
    expect(unverifiedTestRes.status).toBe(400);

    // Authorized admin verifies WBBSE mapping -> records verifiedBy and verifiedAt
    const verifyRes = await apiRequest()
      .patch(`/api/v1/curriculum/mappings/questions/${wbbseMappingId}`)
      .set("Authorization", admin.authHeader)
      .send({ verificationStatus: "VERIFIED", verificationNote: "Checked against official PDF" });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.mapping.verificationStatus).toBe("VERIFIED");
    expect(verifyRes.body.data.mapping.verifiedBy).toBe(admin.user._id.toString());
    expect(verifyRes.body.data.mapping.verifiedAt).toBeTruthy();

    // Duplicate mapping rejected
    const dupMap = await apiRequest()
      .post("/api/v1/curriculum/mappings/questions")
      .set("Authorization", admin.authHeader)
      .send({
        questionId: q1._id,
        curriculumVersionId: wbbseVer._id,
        curriculumSubjectId: wbbseSub._id,
        curriculumChapterId: wbbseCh._id,
        verificationStatus: "VERIFIED",
      });
    expect(dupMap.status).toBe(409);

    // Mismatched boardId vs curriculumVersionId in test generation rejected
    const mismatchedTest = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        boardId: cbse._id,
        curriculumVersionId: wbbseVer._id,
        curriculumChapterIds: [wbbseCh._id],
        questionCount: 1,
        language: "EN",
      });
    expect(mismatchedTest.status).toBe(400);

    // Curriculum-constrained test returns ONLY q1 (never unmapped q2) and records curriculumMappingId
    const testRes = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        curriculumVersionId: wbbseVer._id,
        curriculumChapterIds: [wbbseCh._id],
        questionCount: 1,
        language: "EN",
      });
    expect(testRes.status).toBe(201);
    expect(testRes.body.data.test.questionSnapshots).toHaveLength(1);
    expect(testRes.body.data.test.questionSnapshots[0].questionId).toBe(q1._id.toString());
    expect(testRes.body.data.test.questionSnapshots[0].curriculumMappingId).toBe(wbbseMappingId);

    // Question listing with curriculumVersionId works without ReferenceError
    const qListRes = await apiRequest()
      .get(`/api/v1/questions?curriculumVersionId=${wbbseVer._id}`)
      .set("Authorization", admin.authHeader);
    expect(qListRes.status).toBe(200);
    expect(qListRes.body.data.questions).toHaveLength(1);

    // Unmapping q1 from WBBSE archives mapping history (never hard-deletes) and preserves canonical q1
    const unmapRes = await apiRequest()
      .delete(`/api/v1/curriculum/mappings/questions/${wbbseMappingId}`)
      .set("Authorization", admin.authHeader);
    expect(unmapRes.status).toBe(200);
    expect(unmapRes.body.data.archived).toBe(true);
    expect(await Question.exists({ _id: q1._id })).toBeTruthy();

    const archivedDoc = await QuestionCurriculumMapping.findById(wbbseMappingId).lean();
    expect(archivedDoc).toBeTruthy();
    expect(archivedDoc.mappingStatus).toBe("ARCHIVED");
    expect(archivedDoc.archivedAt).toBeTruthy();

    // Restore archived mapping cleanly
    const restoreRes = await apiRequest()
      .post(`/api/v1/curriculum/mappings/questions/${wbbseMappingId}/restore`)
      .set("Authorization", admin.authHeader);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.mapping.mappingStatus).toBe("ACTIVE");

    // Competitive exam PAST_PAPER mapping works even when legacy source.isPyq is false
    const compMap = await apiRequest()
      .post("/api/v1/curriculum/mappings/exams")
      .set("Authorization", admin.authHeader)
      .send({
        questionId: q2._id,
        examId: jeeExam._id,
        role: "PAST_PAPER",
        examYear: 2024,
        shift: "Shift 1",
        verificationStatus: "VERIFIED",
      });
    expect(compMap.status).toBe(201);

    const jeePyqRes = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        examId: jeeExam._id,
        isPyq: true,
        years: [2024],
        questionCount: 1,
        language: "EN",
      });
    expect(jeePyqRes.status).toBe(201);
    expect(jeePyqRes.body.data.test.questionSnapshots[0].questionId).toBe(q2._id.toString());

    // Wrong year returns 400 (no match)
    const jeeWrongYear = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        examId: jeeExam._id,
        isPyq: true,
        years: [2021],
        questionCount: 1,
        language: "EN",
      });
    expect(jeeWrongYear.status).toBe(400);

    // Student profile rejects mismatched boardId vs curriculumVersionId
    const mismatchRes = await apiRequest()
      .patch("/api/v1/users/me")
      .set("Authorization", student.authHeader)
      .send({
        curriculumProfile: {
          boardId: cbse._id,
          curriculumVersionId: wbbseVer._id,
        },
      });
    expect(mismatchRes.status).toBe(400);
  });

  it("enforces migration verification policy (UNVERIFIED, idempotent, zero writes on dry-run, unresolved reasons, preserves verified mappings)", async () => {
    // Seed baseline first (all seeded versions remain DRAFT)
    const seedRes = await seedCurriculumBaseline();
    expect(seedRes.boardsSeeded).toBeGreaterThanOrEqual(4);
    const seededPublishedCount = await CurriculumVersion.countDocuments({
      status: CURRICULUM_VERSION_STATUSES.PUBLISHED,
    });
    expect(seededPublishedCount).toBe(0);

    // Publish WBCHSE Class 12 v1 manually with official source so migration can target it
    const wbchseBoard = await Board.findOne({ code: "WBCHSE" }).lean();
    const class12 = await GradeClass.findOne({ code: "12" }).lean();
    const wbchse12Ver = await CurriculumVersion.findOne({
      boardId: wbchseBoard._id,
      classId: class12._id,
    });
    expect(wbchse12Ver).toBeTruthy();
    wbchse12Ver.status = CURRICULUM_VERSION_STATUSES.PUBLISHED;
    wbchse12Ver.publishedAt = new Date();
    await wbchse12Ver.save();

    // Create 3 canonical questions:
    // qMapped: WBCHSE_12 + JEE_MAIN PYQ 2024
    // qAlreadyVerified: JEE_MAIN already manually VERIFIED
    // qUntagged: no exam/board tags -> unresolved
    const qMapped = await createCanonicalQuestion(10, {
      academic: { examIds: [wbchse12Exam._id, jeeExam._id], classLevels: ["12"] },
      source: { isPyq: true, examCode: "JEE_MAIN", year: 2024, shift: "Shift 2" },
    });
    const qAlreadyVerified = await createCanonicalQuestion(11, {
      academic: { examIds: [jeeExam._id], classLevels: ["12"] },
    });
    const qUntagged = await createCanonicalQuestion(12, {
      academic: { examIds: [], classLevels: ["12"] },
    });

    const preExistingVerified = await QuestionExamMapping.create({
      questionId: qAlreadyVerified._id,
      examId: jeeExam._id,
      role: QUESTION_EXAM_ROLES.COMPETITIVE_TAG,
      status: MAPPING_STATUSES.ACTIVE,
      verificationStatus: VERIFICATION_STATUSES.VERIFIED,
      verifiedBy: admin.user._id,
      verifiedAt: new Date(),
      notes: "Manually verified before migration",
    });

    // 1. Dry-run performs ZERO writes
    const dryReport = await migrateQuestionBankToCurriculumMappings({ dryRun: true });
    expect(dryReport.dryRun).toBe(true);
    expect(dryReport.totalAcademicScanned).toBe(3);
    expect(dryReport.examMappingsCreated).toBeGreaterThanOrEqual(3); // WBCHSE_12 + JEE_MAIN + PYQ 2024
    expect(dryReport.unresolvedByReason.UNTAGGED_ACADEMIC_QUESTION).toBe(1);
    expect(dryReport.failedCount).toBe(0);

    // Confirm DB was NOT written during dry-run
    expect(await QuestionCurriculumMapping.countDocuments()).toBe(0);
    expect(await QuestionExamMapping.countDocuments()).toBe(1);

    // 2. Live migration creates UNVERIFIED mappings only and preserves existing VERIFIED mapping
    const liveReport = await migrateQuestionBankToCurriculumMappings({ dryRun: false });
    expect(liveReport.dryRun).toBe(false);
    expect(liveReport.failedCount).toBe(0);
    expect(liveReport.curriculumMappingsCreated).toBe(1);
    expect(liveReport.examMappingsAlreadyExisted).toBe(1);
    expect(liveReport.flaggedNeedsReview).toBe(1);
    expect(liveReport.sampleNeedsReviewIds).toContain(qUntagged._id.toString());

    const migratedCurr = await QuestionCurriculumMapping.findOne({ questionId: qMapped._id }).lean();
    expect(migratedCurr).toBeTruthy();
    expect(migratedCurr.verificationStatus).toBe(VERIFICATION_STATUSES.UNVERIFIED);
    expect(migratedCurr.verifiedBy).toBeNull();
    expect(migratedCurr.verifiedAt).toBeNull();
    expect(migratedCurr.mappingSource).toBe("MIGRATION");

    const migratedExams = await QuestionExamMapping.find({ questionId: qMapped._id }).lean();
    expect(migratedExams.length).toBeGreaterThanOrEqual(3);
    for (const m of migratedExams) {
      expect(m.verificationStatus).toBe(VERIFICATION_STATUSES.UNVERIFIED);
      expect(m.verifiedBy).toBeNull();
      expect(m.mappingSource).toBe("MIGRATION");
    }

    // Existing verified mapping was NOT downgraded
    const stillVerified = await QuestionExamMapping.findById(preExistingVerified._id).lean();
    expect(stillVerified.verificationStatus).toBe(VERIFICATION_STATUSES.VERIFIED);

    // 3. Rerun is idempotent (0 new creations, verified still intact)
    const rerunReport = await migrateQuestionBankToCurriculumMappings({ dryRun: false });
    expect(rerunReport.curriculumMappingsCreated).toBe(0);
    expect(rerunReport.examMappingsCreated).toBe(0);
    expect(rerunReport.curriculumMappingsAlreadyExisted).toBe(1);

    // 4. Student test generation excludes UNVERIFIED migrated mapping (qMapped) and returns ONLY qAlreadyVerified
    const jeeTest = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        examId: jeeExam._id,
        questionCount: 1,
        language: "EN",
      });
    expect(jeeTest.status).toBe(201);
    expect(jeeTest.body.data.test.questionSnapshots[0].questionId).toBe(
      qAlreadyVerified._id.toString()
    );
  });

  it("supports blueprint exam mapping precedence, legacy-only compatibility, and detects topic renames / ambiguous subject renames in version compare", async () => {
    // qLegacyOnly: no QuestionExamMapping, only legacy academic.examIds -> remains eligible
    const qLegacyOnly = await createCanonicalQuestion(20, {
      academic: { examIds: [jeeExam._id], classLevels: ["12"] },
    });
    // qBlockedByUnverified: has legacy academic.examIds BUT an UNVERIFIED exam mapping -> excluded
    await createCanonicalQuestion(21, {
      academic: { examIds: [jeeExam._id], classLevels: ["12"] },
    }).then((q) =>
      QuestionExamMapping.create({
        questionId: q._id,
        examId: jeeExam._id,
        role: QUESTION_EXAM_ROLES.COMPETITIVE_TAG,
        status: MAPPING_STATUSES.ACTIVE,
        verificationStatus: VERIFICATION_STATUSES.UNVERIFIED,
      })
    );

    const bp = await Blueprint.create({
      title: "JEE Main Mini Blueprint",
      code: "JEE_MAIN_MINI_BP",
      slug: "jee-main-mini-bp",
      domain: QUESTION_DOMAINS.ACADEMIC,
      examId: jeeExam._id,
      durationSeconds: 600,
      totalMarks: 4,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      sections: [
        {
          key: "PHY_SEC",
          title: "Physics",
          order: 1,
          questionCount: 1,
          marking: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
          selectionRules: {
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            subjectIds: [subject._id],
          },
        },
      ],
      createdBy: admin.user._id,
    });

    const bpTest = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({ blueprintId: bp._id, language: "EN" });
    expect(bpTest.status).toBe(201);
    expect(bpTest.body.data.test.questionSnapshots).toHaveLength(1);
    expect(bpTest.body.data.test.questionSnapshots[0].questionId).toBe(qLegacyOnly._id.toString());

    // Version compare: topic rename + ambiguous subject rename
    const board = (
      await apiRequest()
        .post("/api/v1/curriculum/boards")
        .set("Authorization", admin.authHeader)
        .send({ name: "CBSE", code: "CBSE", boardType: "NATIONAL" })
    ).body.data.board;
    const cls = (
      await apiRequest()
        .post("/api/v1/curriculum/classes")
        .set("Authorization", admin.authHeader)
        .send({ name: "Class 10", code: "10", level: 10 })
    ).body.data.gradeClass;
    const session = (
      await apiRequest()
        .post("/api/v1/curriculum/sessions")
        .set("Authorization", admin.authHeader)
        .send({ name: "2026-27", code: "2026_27", startDate: "2026-04-01", endDate: "2027-03-31" })
    ).body.data.session;

    const v1 = (
      await apiRequest()
        .post("/api/v1/curriculum/versions")
        .set("Authorization", admin.authHeader)
        .send({ boardId: board._id, classId: cls._id, academicSessionId: session._id })
    ).body.data.version;
    const v2 = (
      await apiRequest()
        .post("/api/v1/curriculum/versions")
        .set("Authorization", admin.authHeader)
        .send({ boardId: board._id, classId: cls._id, academicSessionId: session._id })
    ).body.data.version;

    const v1Sub = await CurriculumSubject.create({
      curriculumVersionId: v1._id,
      name: "Science",
      code: "SCI",
      slug: "science",
      order: 1,
    });
    const v1OldSub = await CurriculumSubject.create({
      curriculumVersionId: v1._id,
      name: "Social Studies",
      code: "SST_OLD",
      slug: "social-studies",
      order: 2,
    });
    const v2Sub = await CurriculumSubject.create({
      curriculumVersionId: v2._id,
      name: "Science",
      code: "SCI",
      slug: "science",
      order: 1,
    });
    await CurriculumSubject.create({
      curriculumVersionId: v2._id,
      name: "Social Science",
      code: "SST_NEW",
      slug: "social-science",
      order: 2,
    });

    await CurriculumChapter.create({
      curriculumVersionId: v1._id,
      curriculumSubjectId: v1Sub._id,
      title: "Light",
      slug: "light",
      canonicalKey: "light",
      order: 1,
      topics: [{ title: "Spherical Mirrors", slug: "mirrors", order: 1 }],
    });
    await CurriculumChapter.create({
      curriculumVersionId: v2._id,
      curriculumSubjectId: v2Sub._id,
      title: "Light",
      slug: "light",
      canonicalKey: "light",
      order: 1,
      topics: [{ title: "Concave & Convex Mirrors", slug: "mirrors", order: 1 }],
    });

    const cmpRes = await apiRequest()
      .get(`/api/v1/curriculum/versions/compare?baseVersionId=${v1._id}&targetVersionId=${v2._id}`)
      .set("Authorization", admin.authHeader);
    expect(cmpRes.status).toBe(200);
    const diff = cmpRes.body.data.diff;
    expect(diff.subjectChanges.needsManualReview).toHaveLength(1);
    expect(diff.chapterChanges.modified).toHaveLength(1);
    expect(diff.chapterChanges.modified[0].topicChanges.renamed).toEqual([
      { slug: "mirrors", from: "Spherical Mirrors", to: "Concave & Convex Mirrors" },
    ]);
    expect(v1OldSub).toBeTruthy();
  });
});
