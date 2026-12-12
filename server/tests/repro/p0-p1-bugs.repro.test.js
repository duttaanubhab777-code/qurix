import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { mockCloudinary } from "../helpers/cloudinary.mock.js";
import { User } from "../../src/models/user.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Question } from "../../src/models/question.model.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { Result } from "../../src/models/result.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
  SCORING_STRATEGIES,
} from "../../src/constants/question.constants.js";
import {
  BLUEPRINT_STATUSES,
  TEST_CREATION_MODES,
  TEST_KINDS,
} from "../../src/constants/pattern.constants.js";

/**
 * Phase 0 Baseline Reproduction Suite (P0/P1 Bugs)
 *
 * Each test uses `it.fails(...)` to prove the bug reproduces against the unmodified
 * baseline codebase. As Phase 1 and Phase 2 fix each bug, the corresponding test
 * will flip from `it.fails` to `it` and pass.
 */
describe("Phase 0 — P0/P1 Bug Reproductions (Baseline)", () => {
  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("A1 [P0]: DB ADMIN not in ADMIN_EMAILS should NOT be downgraded to STUDENT on login", async () => {
    await User.create({
      fullName: "Promoted Admin",
      username: "promoted_admin",
      email: "promoted@qurix.test",
      passwordHash: "Password123!",
      role: ROLES.ADMIN,
      isEmailVerified: true,
    });

    const res = await apiRequest()
      .post("/api/v1/auth/login")
      .send({ identifier: "promoted@qurix.test", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe(ROLES.ADMIN);

    const fresh = await User.findOne({ email: "promoted@qurix.test" }).lean();
    expect(fresh.role).toBe(ROLES.ADMIN);
  });

  it("A1 [P0]: DB SUPER_ADMIN whose email is in ADMIN_EMAILS should remain SUPER_ADMIN", async () => {
    const { cookieHeader } = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "admin@qurix.test",
    });

    const res = await apiRequest()
      .get("/api/v1/auth/me")
      .set("Cookie", cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body.data.user.role).toBe(ROLES.SUPER_ADMIN);
  });

  it("A2 [P0]: Direct POST /auth/register must NOT mint an unverified ADMIN for ADMIN_EMAILS", async () => {
    const res = await apiRequest()
      .post("/api/v1/auth/register")
      .send({
        fullName: "Attacker",
        username: "attacker_admin",
        email: "admin@qurix.test",
        password: "Password123!",
      });

    // Should be blocked (404/403/410) or never elevate an unverified account
    expect(res.status).not.toBe(201);
    expect(res.body?.data?.user?.role).not.toBe(ROLES.ADMIN);
  });

  it("A3 [P1]: ADMIN must NOT be able to change their own role or suspend a SUPER_ADMIN", async () => {
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "admin@qurix.test",
    });
    const superAdmin = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "owner@qurix.test",
    });

    const selfRes = await apiRequest()
      .patch(`/api/v1/admin/users/${admin.user._id}/role`)
      .set("Cookie", admin.cookieHeader)
      .send({ role: ROLES.REVIEWER });

    const suspendSaRes = await apiRequest()
      .patch(`/api/v1/admin/users/${superAdmin.user._id}/status`)
      .set("Cookie", admin.cookieHeader)
      .send({ status: "SUSPENDED" });

    expect(selfRes.status).toBe(403);
    expect(suspendSaRes.status).toBe(403);
  });

  it("A4 [P1]: REVIEWER must NOT be able to self-approve their own question", async () => {
    const reviewer = await createAuthenticatedUser({ role: ROLES.REVIEWER });

    const q = await Question.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "science",
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      status: QUESTION_STATUSES.PENDING_REVIEW,
      content: { text: "What is H2O?", assets: [] },
      options: [
        { key: "A", content: { text: "Water", assets: [] } },
        { key: "B", content: { text: "Salt", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: reviewer.user._id,
    });

    const res = await apiRequest()
      .patch(`/api/v1/questions/${q._id}/review`)
      .set("Cookie", reviewer.cookieHeader)
      .send({ action: "APPROVE" });

    expect(res.status).toBe(403);
  });

  it("A5 [P1]: DELETE /uploads/asset must reject publicIds outside qurix/question-assets/", async () => {
    const cloudinaryMock = mockCloudinary();
    try {
      const reviewer = await createAuthenticatedUser({ role: ROLES.REVIEWER });

      const res = await apiRequest()
        .delete("/api/v1/uploads/asset")
        .set("Cookie", reviewer.cookieHeader)
        .send({ publicId: "qurix/answer-sheets/student-private-123" });

      expect(res.status).toBe(403);
      expect(cloudinaryMock.destroySpy).not.toHaveBeenCalled();
    } finally {
      cloudinaryMock.restore();
    }
  });

  it("A6 [P1]: REVIEWER/TEACHER should be allowed to add a chapter in the Studio", async () => {
    const reviewer = await createAuthenticatedUser({ role: ROLES.REVIEWER });
    const subject = await Subject.create({
      name: "Physics",
      slug: "physics",
      code: "PHY",
    });

    const res = await apiRequest()
      .post("/api/v1/chapters")
      .set("Cookie", reviewer.cookieHeader)
      .send({
        subjectId: subject._id.toString(),
        title: "Kinematics",
        slug: "kinematics",
        classLevels: ["11"],
      });

    expect(res.status).toBe(201);
  });

  it("C1 [P0]: GET /attempts/:id should return an active attempt for reload recovery", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const q = await Question.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "trivia",
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      status: QUESTION_STATUSES.APPROVED,
      content: { text: "Reload recovery test question?", assets: [] },
      options: [
        { key: "A", content: { text: "Yes", assets: [] } },
        { key: "B", content: { text: "No", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: student.user._id,
    });
    const testDoc = await Test.create({
      title: "Reload Recovery Test",
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      creationMode: TEST_CREATION_MODES.MANUAL,
      testKind: TEST_KINDS.FUN_QUIZ,
      language: LANGUAGES.EN,
      sections: [{ key: "MAIN", title: "Main", order: 0 }],
      questionSnapshots: [{
        position: 1,
        sectionKey: "MAIN",
        questionId: q._id,
        type: q.type,
        difficulty: q.difficulty,
        contentSnapshot: q.content,
        optionsSnapshot: q.options,
        marksSnapshot: { positive: 4, negative: 0, partial: 0, strategy: SCORING_STRATEGIES.EXACT_MATCH },
        answerSnapshot: q.answer,
      }],
      durationSeconds: 600,
      totalMarks: 4,
      isPublic: true,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      createdBy: student.user._id,
    });

    const attempt = await TestAttempt.create({
      testId: testDoc._id,
      userId: student.user._id,
      attemptNumber: 1,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      responses: [],
    });

    const res = await apiRequest()
      .get(`/api/v1/attempts/${attempt._id}`)
      .set("Cookie", student.cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body.data.attempt._id).toBe(attempt._id.toString());
  });

  it("C2 [P0]: 20 parallel autosaves across 10 questions must lose zero answers", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const questions = await Question.insertMany(
      Array.from({ length: 10 }, (_, i) => ({
        domain: QUESTION_DOMAINS.NON_ACADEMIC,
        categorySlug: "trivia",
        type: QUESTION_TYPES.SINGLE_CORRECT,
        difficulty: DIFFICULTY_LEVELS.EASY,
        language: LANGUAGES.EN,
        status: QUESTION_STATUSES.APPROVED,
        content: { text: `Question number ${i + 1} for concurrency check`, assets: [] },
        options: [
          { key: "A", content: { text: "Opt A", assets: [] } },
          { key: "B", content: { text: "Opt B", assets: [] } },
        ],
        answer: { correctOptions: ["A"] },
        createdBy: student.user._id,
      }))
    );

    const testDoc = await Test.create({
      title: "Concurrency Test",
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      creationMode: TEST_CREATION_MODES.MANUAL,
      testKind: TEST_KINDS.FUN_QUIZ,
      language: LANGUAGES.EN,
      sections: [{ key: "MAIN", title: "Main", order: 0 }],
      questionSnapshots: questions.map((q, idx) => ({
        position: idx + 1,
        sectionKey: "MAIN",
        questionId: q._id,
        type: q.type,
        difficulty: q.difficulty,
        contentSnapshot: q.content,
        optionsSnapshot: q.options,
        marksSnapshot: { positive: 4, negative: 0, partial: 0, strategy: SCORING_STRATEGIES.EXACT_MATCH },
        answerSnapshot: q.answer,
      })),
      durationSeconds: 600,
      totalMarks: 40,
      isPublic: true,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      createdBy: student.user._id,
    });

    const attempt = await TestAttempt.create({
      testId: testDoc._id,
      userId: student.user._id,
      attemptNumber: 1,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      responses: [],
    });

    // Fire 20 parallel response saves across the 10 questions
    const calls = [];
    for (let round = 0; round < 2; round += 1) {
      for (const q of questions) {
        calls.push(
          apiRequest()
            .put(`/api/v1/attempts/${attempt._id}/responses`)
            .set("Cookie", student.cookieHeader)
            .send({
              questionId: q._id.toString(),
              selectedOptions: [round === 0 ? "A" : "B"],
              timeSpentSec: 5,
            })
        );
      }
    }

    const results = await Promise.all(calls);
    const failed = results.filter((r) => r.status !== 200);
    expect(failed.length).toBe(0);

    const updated = await TestAttempt.findById(attempt._id).lean();
    expect(updated.responses.length).toBe(10);
  });

  it("C3 [P1]: Concurrent double-submit must be idempotent and never 500", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const q = await Question.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      categorySlug: "trivia",
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      status: QUESTION_STATUSES.APPROVED,
      content: { text: "Double submit test question", assets: [] },
      options: [
        { key: "A", content: { text: "Yes", assets: [] } },
        { key: "B", content: { text: "No", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: student.user._id,
    });

    const testDoc = await Test.create({
      title: "Double Submit Test",
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      creationMode: TEST_CREATION_MODES.MANUAL,
      testKind: TEST_KINDS.FUN_QUIZ,
      language: LANGUAGES.EN,
      sections: [{ key: "MAIN", title: "Main", order: 0 }],
      questionSnapshots: [
        {
          position: 1,
          sectionKey: "MAIN",
          questionId: q._id,
          type: q.type,
          difficulty: q.difficulty,
          contentSnapshot: q.content,
          optionsSnapshot: q.options,
          marksSnapshot: { positive: 4, negative: 0, partial: 0, strategy: SCORING_STRATEGIES.EXACT_MATCH },
          answerSnapshot: q.answer,
        },
      ],
      durationSeconds: 600,
      totalMarks: 4,
      isPublic: true,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      createdBy: student.user._id,
    });

    const attempt = await TestAttempt.create({
      testId: testDoc._id,
      userId: student.user._id,
      attemptNumber: 1,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      responses: [{ questionId: q._id, sectionKey: "MAIN", selectedOptions: ["A"], timeSpentSec: 10 }],
    });

    const [r1, r2] = await Promise.all([
      apiRequest()
        .post(`/api/v1/attempts/${attempt._id}/submit`)
        .set("Cookie", student.cookieHeader)
        .send({}),
      apiRequest()
        .post(`/api/v1/attempts/${attempt._id}/submit`)
        .set("Cookie", student.cookieHeader)
        .send({}),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);

    const resultCount = await Result.countDocuments({ attemptId: attempt._id });
    expect(resultCount).toBe(1);
  });

  it("D2 [P1]: PATCH /users/profile must persist preferences.theme and preferences.language", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const res = await apiRequest()
      .patch("/api/v1/users/profile")
      .set("Cookie", student.cookieHeader)
      .send({ preferences: { theme: "DARK", language: "BN" } });

    expect(res.status).toBe(200);
    const fresh = await User.findById(student.user._id).lean();
    expect(fresh.preferences?.theme).toBeTruthy();
    expect(fresh.preferences?.language).toBe("BN");
  });
});
