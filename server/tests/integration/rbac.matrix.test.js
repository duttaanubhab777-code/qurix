import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Subject } from "../../src/models/subject.model.js";
import { Question } from "../../src/models/question.model.js";
import { Passage } from "../../src/models/passage.model.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { Result } from "../../src/models/result.model.js";
import { User } from "../../src/models/user.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";
import {
  BLUEPRINT_STATUSES,
  TEST_CREATION_MODES,
  TEST_KINDS,
} from "../../src/constants/pattern.constants.js";

describe("Phase 1 — RBAC Route × Role Matrix & Ownership Tests", () => {
  let actors;

  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    actors = {
      STUDENT: await createAuthenticatedUser({ role: ROLES.STUDENT, email: "m_student@qurix.test" }),
      TEACHER: await createAuthenticatedUser({ role: ROLES.TEACHER, email: "m_teacher@qurix.test" }),
      ADMIN: await createAuthenticatedUser({ role: ROLES.ADMIN, email: "m_admin@qurix.test" }),
      SUPER_ADMIN: await createAuthenticatedUser({
        role: ROLES.SUPER_ADMIN,
        email: "m_super@qurix.test",
      }),
    };
  });

  const adminOnlyEndpoints = [
    "/api/v1/admin/review-stats",
    "/api/v1/admin/users",
  ];

  it.each(adminOnlyEndpoints)(
    "GET %s enforces ADMIN+ access (STUDENT/TEACHER=403, ADMIN/SUPER_ADMIN=200)",
    async (endpoint) => {
      expect((await apiRequest().get(endpoint).set("Cookie", actors.STUDENT.cookieHeader)).status).toBe(403);
      expect((await apiRequest().get(endpoint).set("Cookie", actors.TEACHER.cookieHeader)).status).toBe(403);
      expect((await apiRequest().get(endpoint).set("Cookie", actors.ADMIN.cookieHeader)).status).toBe(200);
      expect((await apiRequest().get(endpoint).set("Cookie", actors.SUPER_ADMIN.cookieHeader)).status).toBe(200);
    }
  );

  const staffReadEndpoints = [
    "/api/v1/admin/overview",
    "/api/v1/admin/stats",
    "/api/v1/admin/audit-logs",
  ];

  it.each(staffReadEndpoints)(
    "GET %s blocks STUDENT (403) and allows TEACHER (scoped), ADMIN, SUPER_ADMIN (200)",
    async (endpoint) => {
      expect((await apiRequest().get(endpoint).set("Cookie", actors.STUDENT.cookieHeader)).status).toBe(403);
      expect((await apiRequest().get(endpoint).set("Cookie", actors.TEACHER.cookieHeader)).status).toBe(200);
      expect((await apiRequest().get(endpoint).set("Cookie", actors.ADMIN.cookieHeader)).status).toBe(200);
      expect((await apiRequest().get(endpoint).set("Cookie", actors.SUPER_ADMIN.cookieHeader)).status).toBe(200);
    }
  );

  it("Platform settings & CSV audit export are SUPER_ADMIN only", async () => {
    for (const role of ["STUDENT", "TEACHER", "ADMIN"]) {
      const getRes = await apiRequest()
        .get("/api/v1/admin/settings")
        .set("Cookie", actors[role].cookieHeader);
      expect(getRes.status).toBe(403);

      const putRes = await apiRequest()
        .put("/api/v1/admin/settings")
        .set("Cookie", actors[role].cookieHeader)
        .send({ registrationOpen: false });
      expect(putRes.status).toBe(403);
    }

    const saGet = await apiRequest()
      .get("/api/v1/admin/settings")
      .set("Cookie", actors.SUPER_ADMIN.cookieHeader);
    expect(saGet.status).toBe(200);

    const saPut = await apiRequest()
      .put("/api/v1/admin/settings")
      .set("Cookie", actors.SUPER_ADMIN.cookieHeader)
      .send({ hideLeaderboardNames: true });
    expect(saPut.status).toBe(200);
    expect(saPut.body.data.settings.hideLeaderboardNames).toBe(true);

    // Audit CSV export: ADMIN -> 403, SUPER_ADMIN -> 200 text/csv
    const adminCsv = await apiRequest()
      .get("/api/v1/admin/audit-logs?format=csv")
      .set("Cookie", actors.ADMIN.cookieHeader);
    expect(adminCsv.status).toBe(403);

    const saCsv = await apiRequest()
      .get("/api/v1/admin/audit-logs?format=csv")
      .set("Cookie", actors.SUPER_ADMIN.cookieHeader);
    expect(saCsv.status).toBe(200);
    expect(saCsv.headers["content-type"]).toContain("text/csv");
  });

  it("A4: Question ownership, re-review on approved edit, self-approve guard, and delete tiers", async () => {
    const teacher2 = await createAuthenticatedUser({
      role: ROLES.TEACHER,
      email: "m_teacher2@qurix.test",
    });

    const qOwnApproved = await Question.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "science",
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      status: QUESTION_STATUSES.APPROVED,
      content: { text: "Approved question by teacher 1", assets: [] },
      options: [
        { key: "A", content: { text: "Yes", assets: [] } },
        { key: "B", content: { text: "No", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: actors.TEACHER.user._id,
    });

    // Teacher 2 cannot edit Teacher 1's question
    const otherEdit = await apiRequest()
      .patch(`/api/v1/questions/${qOwnApproved._id}`)
      .set("Cookie", teacher2.cookieHeader)
      .send({ content: { text: "Hijacked", assets: [] } });
    expect(otherEdit.status).toBe(403);

    // Teacher 1 editing own APPROVED question flips it back to PENDING_REVIEW
    const ownEdit = await apiRequest()
      .patch(`/api/v1/questions/${qOwnApproved._id}`)
      .set("Cookie", actors.TEACHER.cookieHeader)
      .send({ content: { text: "Updated stem by owner", assets: [] } });
    expect(ownEdit.status).toBe(200);
    expect(ownEdit.body.data.question.status).toBe(QUESTION_STATUSES.PENDING_REVIEW);

    // ADMIN cannot self-approve own question when allowSelfApprove=false
    const qAdminOwn = await Question.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "science",
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      status: QUESTION_STATUSES.PENDING_REVIEW,
      content: { text: "Admin own question", assets: [] },
      options: [
        { key: "A", content: { text: "One", assets: [] } },
        { key: "B", content: { text: "Two", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: actors.ADMIN.user._id,
    });

    const selfApprove = await apiRequest()
      .patch(`/api/v1/questions/${qAdminOwn._id}/review`)
      .set("Cookie", actors.ADMIN.cookieHeader)
      .send({ action: "APPROVE" });
    expect(selfApprove.status).toBe(403);

    // SUPER_ADMIN can approve it
    const saApprove = await apiRequest()
      .patch(`/api/v1/questions/${qAdminOwn._id}/review`)
      .set("Cookie", actors.SUPER_ADMIN.cookieHeader)
      .send({ action: "APPROVE" });
    expect(saApprove.status).toBe(200);

    // Delete tiers: Teacher cannot delete non-draft; ADMIN soft-archives; SUPER_ADMIN hard-deletes
    const teacherDelPending = await apiRequest()
      .delete(`/api/v1/questions/${qOwnApproved._id}`)
      .set("Cookie", actors.TEACHER.cookieHeader);
    expect(teacherDelPending.status).toBe(403);

    const adminSoftDel = await apiRequest()
      .delete(`/api/v1/questions/${qOwnApproved._id}`)
      .set("Cookie", actors.ADMIN.cookieHeader);
    expect(adminSoftDel.status).toBe(200);
    const archived = await Question.findById(qOwnApproved._id).lean();
    expect(archived.status).toBe(QUESTION_STATUSES.ARCHIVED);

    const saHardDel = await apiRequest()
      .delete(`/api/v1/questions/${qOwnApproved._id}?hard=true`)
      .set("Cookie", actors.SUPER_ADMIN.cookieHeader);
    expect(saHardDel.status).toBe(200);
    expect(await Question.findById(qOwnApproved._id)).toBeNull();
  });

  it("A6: Teacher chapter creation respects assignedSubjectIds scope", async () => {
    const physics = await Subject.create({ name: "Physics", slug: "physics", code: "PHY" });
    const chemistry = await Subject.create({ name: "Chemistry", slug: "chemistry", code: "CHE" });

    // Restrict teacher to Physics only
    await User.updateOne(
      { _id: actors.TEACHER.user._id },
      { $set: { assignedSubjectIds: [physics._id] } }
    );

    const allowedRes = await apiRequest()
      .post("/api/v1/chapters")
      .set("Cookie", actors.TEACHER.cookieHeader)
      .send({
        subjectId: physics._id.toString(),
        title: "Laws of Motion",
        slug: "laws-of-motion",
        classLevels: ["11"],
      });
    expect(allowedRes.status).toBe(201);

    const deniedRes = await apiRequest()
      .post("/api/v1/chapters")
      .set("Cookie", actors.TEACHER.cookieHeader)
      .send({
        subjectId: chemistry._id.toString(),
        title: "Organic Basics",
        slug: "organic-basics",
        classLevels: ["11"],
      });
    expect(deniedRes.status).toBe(403);
  });

  it("E1 & E3: Teacher passage edit & test results are scoped to own resources", async () => {
    const teacher2 = await createAuthenticatedUser({
      role: ROLES.TEACHER,
      email: "m_teacher_scope@qurix.test",
    });

    const passage = await Passage.create({
      title: "Teacher 1 Passage",
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "reading",
      language: LANGUAGES.EN,
      content: { text: "A sample reading comprehension passage.", assets: [] },
      createdBy: actors.TEACHER.user._id,
    });

    const otherPassageEdit = await apiRequest()
      .patch(`/api/v1/passages/${passage._id}`)
      .set("Cookie", teacher2.cookieHeader)
      .send({ title: "Hijacked Passage" });
    expect(otherPassageEdit.status).toBe(403);

    const ownPassageEdit = await apiRequest()
      .patch(`/api/v1/passages/${passage._id}`)
      .set("Cookie", actors.TEACHER.cookieHeader)
      .send({ title: "Updated Teacher 1 Passage" });
    expect(ownPassageEdit.status).toBe(200);

    const qForTest = await Question.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "reading",
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      status: QUESTION_STATUSES.APPROVED,
      content: { text: "Sample quiz question?", assets: [] },
      options: [
        { key: "A", content: { text: "Yes", assets: [] } },
        { key: "B", content: { text: "No", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: actors.TEACHER.user._id,
    });

    const testDoc = await Test.create({
      title: "Teacher 1 Quiz",
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      creationMode: TEST_CREATION_MODES.MANUAL,
      testKind: TEST_KINDS.FUN_QUIZ,
      language: LANGUAGES.EN,
      sections: [{ key: "MAIN", title: "Main", order: 0 }],
      questionSnapshots: [
        {
          questionId: qForTest._id,
          sectionKey: "MAIN",
          position: 1,
          type: qForTest.type,
          difficulty: qForTest.difficulty,
          contentSnapshot: {
            text: qForTest.content.text,
            assets: [],
          },
          optionsSnapshot: qForTest.options,
          answerSnapshot: qForTest.answer,
          marksSnapshot: { correct: 4, incorrect: 0, unattempted: 0 },
        },
      ],
      durationSeconds: 600,
      totalMarks: 4,
      isPublic: true,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      createdBy: actors.TEACHER.user._id,
    });

    const attemptDoc = await TestAttempt.create({
      testId: testDoc._id,
      userId: actors.STUDENT.user._id,
      attemptNumber: 1,
      status: "SUBMITTED",
      startedAt: new Date(Date.now() - 60_000),
      submittedAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      responses: [],
    });

    const resultDoc = await Result.create({
      attemptId: attemptDoc._id,
      testId: testDoc._id,
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      userId: actors.STUDENT.user._id,
      totalMarks: 4,
      obtainedMarks: 4,
      percentage: 100,
      accuracy: 100,
      correctCount: 1,
      incorrectCount: 0,
      unattemptedCount: 0,
      totalTimeSeconds: 30,
    });

    const otherResults = await apiRequest()
      .get(`/api/v1/results/${resultDoc._id}`)
      .set("Cookie", teacher2.cookieHeader);
    expect(otherResults.status).toBe(403);

    const ownResults = await apiRequest()
      .get(`/api/v1/results/${resultDoc._id}`)
      .set("Cookie", actors.TEACHER.cookieHeader);
    expect(ownResults.status).toBe(200);

    const adminResults = await apiRequest()
      .get(`/api/v1/results/${resultDoc._id}`)
      .set("Cookie", actors.ADMIN.cookieHeader);
    expect(adminResults.status).toBe(200);
  });
});
