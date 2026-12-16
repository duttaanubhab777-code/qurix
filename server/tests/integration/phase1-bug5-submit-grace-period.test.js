import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { submitAttempt } from "../../src/services/attempt.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";

describe("Phase 1 Bug #5 — Enforce grace period on safety-net responses during submitAttempt", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  const createTestFixture = async (studentId) => {
    const qId = new mongoose.Types.ObjectId();
    const test = await Test.create({
      title: "Timer Enforcement Test",
      domain: "NON_ACADEMIC",
      categorySlug: "general",
      testKind: "CURATED_PAPER",
      createdBy: studentId,
      durationSeconds: 600,
      totalMarks: 4,
      isPublic: true,
      questionSnapshots: [
        {
          questionId: qId,
          position: 1,
          sectionKey: "SEC_A",
          type: "SINGLE_CORRECT",
          difficulty: "EASY",
          contentSnapshot: { text: "2 + 2 = ?", assets: [] },
          optionsSnapshot: [
            { key: "A", content: { text: "3", assets: [] } },
            { key: "B", content: { text: "4", assets: [] } },
          ],
          answerSnapshot: { correctOptions: ["B"] },
          marksSnapshot: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
        },
      ],
    });
    return { test, qId };
  };

  it("accepts safety-net responses submitted within the 30-second grace period after expiresAt", async () => {
    const { user: student } = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const { test, qId } = await createTestFixture(student._id);

    const now = Date.now();
    const attempt = await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 1,
      state: "IN_PROGRESS",
      startedAt: new Date(now - 610 * 1000),
      expiresAt: new Date(now - 10 * 1000), // 10s past expiry (within 30s grace)
    });

    const res = await submitAttempt(attempt._id.toString(), student._id.toString(), {
      responses: [{ questionId: qId.toString(), selectedOptions: ["B"] }],
    });

    expect(res.attempt.state).toBe("TIMED_OUT");
    expect(res.result.obtainedMarks).toBe(4);
    expect(res.result.correctCount).toBe(1);
  });

  it("ignores safety-net responses submitted past the 30-second grace period", async () => {
    const { user: student } = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const { test, qId } = await createTestFixture(student._id);

    const now = Date.now();
    const attempt = await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 1,
      state: "IN_PROGRESS",
      startedAt: new Date(now - 700 * 1000),
      expiresAt: new Date(now - 60 * 1000), // 60s past expiry (beyond 30s grace)
    });

    const res = await submitAttempt(attempt._id.toString(), student._id.toString(), {
      responses: [{ questionId: qId.toString(), selectedOptions: ["B"] }],
    });

    expect(res.attempt.state).toBe("TIMED_OUT");
    expect(res.result.obtainedMarks).toBe(0);
    expect(res.result.unansweredCount).toBe(1);
  });
});
