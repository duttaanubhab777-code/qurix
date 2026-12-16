import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { clearTestDb, connectTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { Result } from "../../src/models/result.model.js";
import mongoose from "mongoose";

describe("Bug Hunt H1 — Test Analytics accuracyPercent, hardestQuestions & Teacher ownership", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("computes real avgAccuracy, hardestQuestions, testKind/totalMarks and blocks other teachers with 403", async () => {
    const ownerTeacher = await createAuthenticatedUser({
      role: ROLES.TEACHER,
      email: "h1_owner@qurix.test",
      username: "h1_owner",
    });
    const otherTeacher = await createAuthenticatedUser({
      role: ROLES.TEACHER,
      email: "h1_other@qurix.test",
      username: "h1_other",
    });
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "h1_admin@qurix.test",
      username: "h1_admin",
    });
    const student1 = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "h1_s1@qurix.test",
      username: "h1_s1",
    });
    const student2 = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "h1_s2@qurix.test",
      username: "h1_s2",
    });

    const q1Id = new mongoose.Types.ObjectId();
    const q2Id = new mongoose.Types.ObjectId();

    const test = await Test.create({
      title: "H1 Analytics Verification Test",
      testKind: "FULL_SYLLABUS",
      durationSeconds: 600,
      totalQuestions: 2,
      totalMarks: 8,
      createdBy: ownerTeacher.user._id,
      sections: [{ key: "SEC_A", title: "Section A", order: 0 }],
      questionSnapshots: [
        {
          questionId: q1Id,
          sectionKey: "SEC_A",
          position: 1,
          type: "SINGLE_CORRECT",
          difficulty: "EASY",
          contentSnapshot: { text: "Easy Q1" },
          optionsSnapshot: [
            { key: "A", content: { text: "1" } },
            { key: "B", content: { text: "2" } },
          ],
          marksSnapshot: { positive: 4, negative: 1 },
          answerSnapshot: { correctOptions: ["A"] },
        },
        {
          questionId: q2Id,
          sectionKey: "SEC_A",
          position: 2,
          type: "SINGLE_CORRECT",
          difficulty: "HARD",
          contentSnapshot: { text: "Hard Q2" },
          optionsSnapshot: [
            { key: "A", content: { text: "1" } },
            { key: "B", content: { text: "2" } },
          ],
          marksSnapshot: { positive: 4, negative: 1 },
          answerSnapshot: { correctOptions: ["B"] },
        },
      ],
    });

    // Student 1: Q1 correct, Q2 wrong -> accuracyPercent = 50
    const attempt1 = await TestAttempt.create({
      testId: test._id,
      userId: student1.user._id,
      state: "SUBMITTED",
      startedAt: new Date(Date.now() - 120_000),
      expiresAt: new Date(Date.now() + 480_000),
      submittedAt: new Date(),
      responses: [
        { questionId: q1Id, sectionKey: "SEC_A", selectedOptions: ["A"] },
        { questionId: q2Id, sectionKey: "SEC_A", selectedOptions: ["A"] },
      ],
    });
    await Result.create({
      attemptId: attempt1._id,
      testId: test._id,
      userId: student1.user._id,
      domain: "ACADEMIC",
      obtainedMarks: 3,
      totalMarks: 8,
      percentage: 37.5,
      accuracyPercent: 50,
      correctCount: 1,
      incorrectCount: 1,
    });

    // Student 2: Q1 correct, Q2 wrong -> accuracyPercent = 50
    const attempt2 = await TestAttempt.create({
      testId: test._id,
      userId: student2.user._id,
      state: "SUBMITTED",
      startedAt: new Date(Date.now() - 120_000),
      expiresAt: new Date(Date.now() + 480_000),
      submittedAt: new Date(),
      responses: [
        { questionId: q1Id, sectionKey: "SEC_A", selectedOptions: ["A"] },
        { questionId: q2Id, sectionKey: "SEC_A", selectedOptions: ["A"] },
      ],
    });
    await Result.create({
      attemptId: attempt2._id,
      testId: test._id,
      userId: student2.user._id,
      domain: "ACADEMIC",
      obtainedMarks: 3,
      totalMarks: 8,
      percentage: 37.5,
      accuracyPercent: 50,
      correctCount: 1,
      incorrectCount: 1,
    });

    // 1. Another teacher must be blocked (403)
    const forbiddenRes = await apiRequest()
      .get(`/api/v1/analytics/tests/${test._id}`)
      .set("Cookie", otherTeacher.cookieHeader);
    expect(forbiddenRes.status).toBe(403);

    // 2. Owner teacher gets accurate metrics + hardestQuestions
    const ownerRes = await apiRequest()
      .get(`/api/v1/analytics/tests/${test._id}`)
      .set("Cookie", ownerTeacher.cookieHeader);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data.testKind).toBe("FULL_SYLLABUS");
    expect(ownerRes.body.data.totalMarks).toBe(8);
    expect(ownerRes.body.data.avgAccuracy).toBe(50);
    expect(ownerRes.body.data.hardestQuestions.length).toBe(2);
    // Q2 has 0% accuracy so it must be ranked hardest (#1)
    expect(ownerRes.body.data.hardestQuestions[0].questionId).toBe(q2Id.toString());
    expect(ownerRes.body.data.hardestQuestions[0].accuracy).toBe(0);
    expect(ownerRes.body.data.hardestQuestions[0].attempts).toBe(2);
    expect(ownerRes.body.data.hardestQuestions[1].questionId).toBe(q1Id.toString());
    expect(ownerRes.body.data.hardestQuestions[1].accuracy).toBe(100);

    // 3. Admin can still view any test's analytics
    const adminRes = await apiRequest()
      .get(`/api/v1/analytics/tests/${test._id}`)
      .set("Cookie", admin.cookieHeader);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.avgAccuracy).toBe(50);
  });
});
