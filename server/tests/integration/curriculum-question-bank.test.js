import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Exam } from "../../src/models/exam.model.js";
import { AcademicQuestion, Question } from "../../src/models/question.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { EXAM_CATEGORIES } from "../../src/constants/exam.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";

describe("Multi-Board Curriculum, Version Lifecycle & Central Question Bank", () => {
  let admin;
  let student;
  let subject;
  let chapter;
  let jeeExam;

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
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
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  const createCanonicalQuestion = (idx = 1) =>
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
    });

  it("enforces RBAC, creates boards/classes/sessions/versions, prevents duplicates, and hides drafts from students", async () => {
    const forbidden = await apiRequest()
      .post("/api/v1/curriculum/boards")
      .set("Authorization", student.authHeader)
      .send({ name: "WBBSE", code: "WBBSE", boardType: "STATE" });
    expect(forbidden.status).toBe(403);

    const bRes = await apiRequest()
      .post("/api/v1/curriculum/boards")
      .set("Authorization", admin.authHeader)
      .send({ name: "West Bengal Board of Secondary Education", shortName: "WBBSE", code: "WBBSE", state: "West Bengal", boardType: "STATE" });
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

    // Create draft v1
    const v1Res = await apiRequest()
      .post("/api/v1/curriculum/versions")
      .set("Authorization", admin.authHeader)
      .send({ boardId, classId, academicSessionId: sessionId, version: 1 });
    expect(v1Res.status).toBe(201);
    const v1Id = v1Res.body.data.version._id;

    // Duplicate v1 rejected
    const dupV1 = await apiRequest()
      .post("/api/v1/curriculum/versions")
      .set("Authorization", admin.authHeader)
      .send({ boardId, classId, academicSessionId: sessionId, version: 1 });
    expect(dupV1.status).toBe(409);

    // Draft is hidden from students
    const studentListDraft = await apiRequest()
      .get("/api/v1/curriculum/versions")
      .set("Authorization", student.authHeader);
    expect(studentListDraft.status).toBe(200);
    expect(studentListDraft.body.data.versions.length).toBe(0);

    // Publish v1 -> visible to students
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

    // Clone v1 -> v2, publish v2 -> v1 becomes SUPERSEDED (preserved, not deleted)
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
  });

  it("maps one canonical question to multiple boards without duplicating content, blocks out-of-syllabus leaks, and supports competitive tests", async () => {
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
        .send({ boardId: wbbse._id, classId: cls10._id, academicSessionId: session._id })
    ).body.data.version;

    const cbseVer = (
      await apiRequest()
        .post("/api/v1/curriculum/versions")
        .set("Authorization", admin.authHeader)
        .send({ boardId: cbse._id, classId: cls10._id, academicSessionId: session._id })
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

    // Map q1 to BOTH WBBSE and CBSE
    const mapWbbse = await apiRequest()
      .post("/api/v1/curriculum/mappings/questions")
      .set("Authorization", admin.authHeader)
      .send({
        questionId: q1._id,
        curriculumVersionId: wbbseVer._id,
        curriculumSubjectId: wbbseSub._id,
        curriculumChapterId: wbbseCh._id,
        verificationStatus: "VERIFIED",
      });
    expect(mapWbbse.status).toBe(201);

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

    // Publish both versions
    await apiRequest()
      .post(`/api/v1/curriculum/versions/${wbbseVer._id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "PUBLISHED" });
    await apiRequest()
      .post(`/api/v1/curriculum/versions/${cbseVer._id}/status`)
      .set("Authorization", admin.authHeader)
      .send({ status: "PUBLISHED" });

    // Curriculum-constrained test returns ONLY q1 (never unmapped q2)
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

    // Unmapping q1 from WBBSE archives mapping history (never hard-deletes) and preserves canonical q1
    const unmapRes = await apiRequest()
      .delete(`/api/v1/curriculum/mappings/questions/${mapWbbse.body.data.mapping._id}`)
      .set("Authorization", admin.authHeader);
    expect(unmapRes.status).toBe(200);
    expect(unmapRes.body.data.archived).toBe(true);
    expect(await Question.exists({ _id: q1._id })).toBeTruthy();

    const archivedDoc = await QuestionCurriculumMapping.findById(mapWbbse.body.data.mapping._id).lean();
    expect(archivedDoc).toBeTruthy();
    expect(archivedDoc.mappingStatus).toBe("ARCHIVED");
    expect(archivedDoc.archivedAt).toBeTruthy();

    // Restore archived mapping cleanly
    const restoreRes = await apiRequest()
      .post(`/api/v1/curriculum/mappings/questions/${mapWbbse.body.data.mapping._id}/restore`)
      .set("Authorization", admin.authHeader);
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.mapping.mappingStatus).toBe("ACTIVE");

    // Competitive exam mapping works independently without any school-board curriculum
    const compMap = await apiRequest()
      .post("/api/v1/curriculum/mappings/exams")
      .set("Authorization", admin.authHeader)
      .send({
        questionId: q2._id,
        examId: jeeExam._id,
        role: "COMPETITIVE_TAG",
        verificationStatus: "VERIFIED",
      });
    expect(compMap.status).toBe(201);

    const jeeTestRes = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: "ACADEMIC",
        examId: jeeExam._id,
        questionCount: 1,
        language: "EN",
      });
    expect(jeeTestRes.status).toBe(201);
    expect(jeeTestRes.body.data.test.questionSnapshots[0].questionId).toBe(q2._id.toString());

    // Student profile rejects mismatched boardId vs curriculumVersionId
    const mismatchRes = await apiRequest()
      .patch("/api/v1/users/me")
      .set("Authorization", student.authHeader)
      .send({
        curriculumProfile: {
          boardId: cbseBoard._id,
          curriculumVersionId: wbbseV1._id,
        },
      });
    expect(mismatchRes.status).toBe(400);
  });
});
