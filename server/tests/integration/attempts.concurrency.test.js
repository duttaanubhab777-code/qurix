import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { getTestApp } from "../helpers/app.helper.js";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { Result } from "../../src/models/result.model.js";
import { User } from "../../src/models/user.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { ATTEMPT_STATES } from "../../src/constants/status.constants.js";
import {
  BLUEPRINT_STATUSES,
  TEST_CREATION_MODES,
  TEST_KINDS,
} from "../../src/constants/pattern.constants.js";
import {
  DIFFICULTY_LEVELS,
  LANGUAGES,
  QUESTION_DOMAINS,
  QUESTION_TYPES,
  SCORING_STRATEGIES,
} from "../../src/constants/question.constants.js";
import { sweepExpiredAttempts } from "../../src/services/attempt.service.js";

const buildSampleTest = async ({ createdBy, questionCount = 10, durationSeconds = 1800 }) => {
  const snapshots = Array.from({ length: questionCount }, (_, idx) => ({
    position: idx + 1,
    questionId: new mongoose.Types.ObjectId(),
    sectionKey: idx < Math.ceil(questionCount / 2) ? "PHY" : "CHEM",
    type: QUESTION_TYPES.SINGLE_CORRECT,
    difficulty: DIFFICULTY_LEVELS.MEDIUM,
    contentSnapshot: { text: `Sample Question ${idx + 1}`, assets: [] },
    optionsSnapshot: [
      { key: "A", content: { text: "Option A", assets: [] } },
      { key: "B", content: { text: "Option B", assets: [] } },
      { key: "C", content: { text: "Option C", assets: [] } },
      { key: "D", content: { text: "Option D", assets: [] } },
    ],
    answerSnapshot: { correctOptions: ["A"] },
    marksSnapshot: {
      positive: 4,
      negative: 1,
      partial: 0,
      strategy: SCORING_STRATEGIES.EXACT_MATCH,
    },
  }));

  return Test.create({
    title: `Concurrency Test (${questionCount} Qs)`,
    domain: QUESTION_DOMAINS.NON_ACADEMIC,
    creationMode: TEST_CREATION_MODES.MANUAL,
    testKind: TEST_KINDS.FUN_QUIZ,
    language: LANGUAGES.EN,
    sections: [
      { key: "PHY", title: "Physics", order: 0 },
      { key: "CHEM", title: "Chemistry", order: 1 },
    ],
    createdBy,
    durationSeconds,
    totalMarks: questionCount * 4,
    isPublic: true,
    status: BLUEPRINT_STATUSES.PUBLISHED,
    questionSnapshots: snapshots,
  });
};

describe("Phase 2 — Exam Engine Concurrency, Recovery & Lifecycle (C1–C4, C8–C9)", () => {
  let app;

  beforeAll(async () => {
    await connectTestDb();
    app = getTestApp();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("C1: GET /attempts/:id recovers active attempt with serverNow and stripped answerSnapshot, enforcing owner/staff RBAC", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const otherStudent = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const teacher = await createAuthenticatedUser({ role: ROLES.TEACHER });
    const testDoc = await buildSampleTest({ createdBy: student.user._id, questionCount: 3 });

    const startRes = await request(app)
      .post("/api/v1/attempts/start")
      .set("Cookie", student.cookieHeader)
      .send({ testId: String(testDoc._id) });
    expect(startRes.status).toBe(201);
    const attemptId = startRes.body.data.attempt._id;

    // Owner can recover
    const getRes = await request(app)
      .get(`/api/v1/attempts/${attemptId}`)
      .set("Cookie", student.cookieHeader);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.serverNow).toBeTruthy();
    expect(getRes.body.data.test.questionSnapshots).toHaveLength(3);
    expect(getRes.body.data.test.questionSnapshots[0].answerSnapshot).toBeUndefined();

    // Another student is blocked
    const otherRes = await request(app)
      .get(`/api/v1/attempts/${attemptId}`)
      .set("Cookie", otherStudent.cookieHeader);
    expect(otherRes.status).toBe(403);

    // Teacher with GRADING_PERFORM can inspect
    const teacherRes = await request(app)
      .get(`/api/v1/attempts/${attemptId}`)
      .set("Cookie", teacher.cookieHeader);
    expect(teacherRes.status).toBe(200);

    // GET /attempts/active lists student's in-progress attempt with remainingSec
    const activeRes = await request(app)
      .get("/api/v1/attempts/active")
      .set("Cookie", student.cookieHeader);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.data.activeAttempts).toHaveLength(1);
    expect(activeRes.body.data.activeAttempts[0].attemptId).toBe(attemptId);
    expect(activeRes.body.data.activeAttempts[0].remainingSec).toBeGreaterThan(0);
  });

  it("C2: handles 50 parallel autosaves across 10 questions with zero lost writes and zero VersionError", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const testDoc = await buildSampleTest({ createdBy: student.user._id, questionCount: 10 });

    const startRes = await request(app)
      .post("/api/v1/attempts/start")
      .set("Cookie", student.cookieHeader)
      .send({ testId: String(testDoc._id) });
    const attemptId = startRes.body.data.attempt._id;
    const questions = testDoc.questionSnapshots;

    // Fire 50 concurrent saves (5 updates per question with increasing seq 1..5)
    const optionsCycle = ["A", "B", "C", "D", "A"];
    const jobs = [];
    for (let round = 0; round < 5; round++) {
      for (let qIdx = 0; qIdx < 10; qIdx++) {
        jobs.push(
          request(app)
            .put(`/api/v1/attempts/${attemptId}/responses`)
            .set("Cookie", student.cookieHeader)
            .send({
              questionId: String(questions[qIdx].questionId),
              selectedOptions: [optionsCycle[round]],
              timeSpentSec: (round + 1) * 5,
              seq: round + 1,
            })
        );
      }
    }

    const responses = await Promise.all(jobs);
    for (const res of responses) {
      expect(res.status).toBe(200);
    }

    const freshAttempt = await TestAttempt.findById(attemptId).lean();
    expect(freshAttempt.responses).toHaveLength(10);
    // Every question must have seq === 5 (monotonic guard prevents stale seq overwrite)
    for (const r of freshAttempt.responses) {
      expect(r.seq).toBe(5);
      expect(r.selectedOptions).toEqual(["A"]);
      expect(r.sectionKey).toMatch(/^(PHY|CHEM)$/);
    }
  });

  it("C2: rejects out-of-order stale seq, invalid questionId, and invalid option keys, and supports bulk save", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const testDoc = await buildSampleTest({ createdBy: student.user._id, questionCount: 3 });

    const startRes = await request(app)
      .post("/api/v1/attempts/start")
      .set("Cookie", student.cookieHeader)
      .send({ testId: String(testDoc._id) });
    const attemptId = startRes.body.data.attempt._id;
    const q0 = String(testDoc.questionSnapshots[0].questionId);
    const q1 = String(testDoc.questionSnapshots[1].questionId);

    // Save seq 5 first
    const r5 = await request(app)
      .put(`/api/v1/attempts/${attemptId}/responses`)
      .set("Cookie", student.cookieHeader)
      .send({ questionId: q0, selectedOptions: ["B"], seq: 5 });
    expect(r5.status).toBe(200);

    // Stale seq 2 arrives later — must NOT overwrite "B"
    const r2 = await request(app)
      .put(`/api/v1/attempts/${attemptId}/responses`)
      .set("Cookie", student.cookieHeader)
      .send({ questionId: q0, selectedOptions: ["D"], seq: 2 });
    expect(r2.status).toBe(200);

    const afterStale = await TestAttempt.findById(attemptId).lean();
    const savedQ0 = afterStale.responses.find((r) => String(r.questionId) === q0);
    expect(savedQ0.selectedOptions).toEqual(["B"]);
    expect(savedQ0.seq).toBe(5);

    // Invalid questionId -> 400
    const badQ = await request(app)
      .put(`/api/v1/attempts/${attemptId}/responses`)
      .set("Cookie", student.cookieHeader)
      .send({ questionId: String(new mongoose.Types.ObjectId()), selectedOptions: ["A"], seq: 1 });
    expect(badQ.status).toBe(400);

    // Invalid option key -> 400
    const badOpt = await request(app)
      .put(`/api/v1/attempts/${attemptId}/responses`)
      .set("Cookie", student.cookieHeader)
      .send({ questionId: q0, selectedOptions: ["Z"], seq: 6 });
    expect(badOpt.status).toBe(400);

    // Bulk save
    const bulkRes = await request(app)
      .put(`/api/v1/attempts/${attemptId}/responses/bulk`)
      .set("Cookie", student.cookieHeader)
      .send({
        responses: [
          { questionId: q0, selectedOptions: ["A"], seq: 6 },
          { questionId: q1, selectedOptions: ["C"], seq: 1 },
        ],
      });
    expect(bulkRes.status).toBe(200);

    const afterBulk = await TestAttempt.findById(attemptId).lean();
    expect(afterBulk.responses.find((r) => String(r.questionId) === q0).selectedOptions).toEqual(["A"]);
    expect(afterBulk.responses.find((r) => String(r.questionId) === q1).selectedOptions).toEqual(["C"]);
  });

  it("C3: 2 concurrent submit calls are idempotent — single Result, single point award, safety-net responses flushed", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const testDoc = await buildSampleTest({ createdBy: student.user._id, questionCount: 2 });

    const startRes = await request(app)
      .post("/api/v1/attempts/start")
      .set("Cookie", student.cookieHeader)
      .send({ testId: String(testDoc._id) });
    const attemptId = startRes.body.data.attempt._id;
    const q0 = String(testDoc.questionSnapshots[0].questionId);
    const q1 = String(testDoc.questionSnapshots[1].questionId);

    const payload = {
      responses: [
        { questionId: q0, selectedOptions: ["A"], seq: 1 },
        { questionId: q1, selectedOptions: ["A"], seq: 1 },
      ],
    };

    const [sub1, sub2] = await Promise.all([
      request(app)
        .post(`/api/v1/attempts/${attemptId}/submit`)
        .set("Cookie", student.cookieHeader)
        .send(payload),
      request(app)
        .post(`/api/v1/attempts/${attemptId}/submit`)
        .set("Cookie", student.cookieHeader)
        .send(payload),
    ]);

    expect(sub1.status).toBe(200);
    expect(sub2.status).toBe(200);

    const results = await Result.find({ attemptId }).lean();
    expect(results).toHaveLength(1);
    expect(results[0].correctCount).toBe(2);
    expect(results[0].obtainedMarks).toBe(8);

    // Points awarded exactly once: 2 correct * 2 pts = 4 pts
    const updatedUser = await User.findById(student.user._id).lean();
    expect(updatedUser.gamification.totalPoints).toBe(4);
  });

  it("C8: sweepExpiredAttempts lazily finalizes expired IN_PROGRESS attempts as TIMED_OUT", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const testDoc = await buildSampleTest({ createdBy: student.user._id, questionCount: 2 });

    const expiredAttempt = await TestAttempt.create({
      testId: testDoc._id,
      userId: student.user._id,
      attemptNumber: 1,
      state: ATTEMPT_STATES.IN_PROGRESS,
      startedAt: new Date(Date.now() - 60 * 60 * 1000),
      expiresAt: new Date(Date.now() - 5 * 60 * 1000),
      responses: [
        {
          questionId: testDoc.questionSnapshots[0].questionId,
          sectionKey: "PHY",
          selectedOptions: ["A"],
          seq: 1,
        },
      ],
    });

    const swept = await sweepExpiredAttempts({ userId: student.user._id });
    expect(swept.swept).toBe(1);

    const fresh = await TestAttempt.findById(expiredAttempt._id).lean();
    expect(fresh.state).toBe(ATTEMPT_STATES.TIMED_OUT);
    const result = await Result.findOne({ attemptId: expiredAttempt._id }).lean();
    expect(result).toBeTruthy();
    expect(result.correctCount).toBe(1);
  });

  it("C9: concurrent startAttempt calls on same test do not fail with raw E11000 duplicate key error", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const testDoc = await buildSampleTest({ createdBy: student.user._id, questionCount: 2 });

    const [s1, s2] = await Promise.all([
      request(app)
        .post("/api/v1/attempts/start")
        .set("Cookie", student.cookieHeader)
        .send({ testId: String(testDoc._id) }),
      request(app)
        .post("/api/v1/attempts/start")
        .set("Cookie", student.cookieHeader)
        .send({ testId: String(testDoc._id) }),
    ]);

    expect([200, 201]).toContain(s1.status);
    expect([200, 201]).toContain(s2.status);
    const attempts = await TestAttempt.find({ testId: testDoc._id, userId: student.user._id }).lean();
    expect(attempts.length).toBeGreaterThanOrEqual(1);
  });
});
