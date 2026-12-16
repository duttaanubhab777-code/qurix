import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import mongoose from "mongoose";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { Result } from "../../src/models/result.model.js";
import * as cloudinaryConfig from "../../src/config/cloudinary.js";
import { cleanupExpiredAnswerSheets } from "../../src/services/upload.service.js";

describe("Round 2 Item 6 — cleanupExpiredAnswerSheets excludes pending attempts before limit(100)", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    vi.restoreAllMocks();
  });

  it("cleans graded expired attempts even when 100+ expired attempts are pending manual grading", async () => {
    vi.spyOn(cloudinaryConfig, "isCloudinaryConfigured").mockReturnValue(true);
    const destroyMock = vi
      .spyOn(cloudinaryConfig.cloudinary.uploader, "destroy")
      .mockResolvedValue({ result: "ok" });

    const student = await User.create({
      fullName: "Student 6",
      username: "student_item6",
      email: "student_item6@example.com",
      passwordHash: "hash",
      role: "STUDENT",
      isEmailVerified: true,
    });
    const qId = new mongoose.Types.ObjectId();
    const test = await Test.create({
      title: "Cleanup Test",
      domain: "ACADEMIC",
      createdBy: student._id,
      durationSeconds: 1800,
      domain: "ACADEMIC",
      totalMarks: 10,
      sections: [{ key: "SEC_A", title: "Section A", questionCount: 1 }],
      questionSnapshots: [
        {
          questionId: qId,
          sectionKey: "SEC_A",
          position: 1,
          difficulty: "MEDIUM",
          type: "SHORT_ANSWER",
          contentSnapshot: { text: "Explain.", assets: [] },
          optionsSnapshot: [],
          answerSnapshot: { correctOptions: [], textAnswer: "Yes" },
          marksSnapshot: { positive: 10, negative: 0, partial: 0 },
        },
      ],
    });

    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    const pendingAttempts = await TestAttempt.insertMany(
      Array.from({ length: 100 }, (_, i) => ({
        testId: test._id,
        userId: student._id,
        attemptNumber: i + 1,
        state: "SUBMITTED",
        startedAt: tenDaysAgo,
        expiresAt: tenDaysAgo,
        submittedAt: tenDaysAgo,
        createdAt: tenDaysAgo,
        responses: [
          {
            questionId: qId,
            sectionKey: "SEC_A",
            answerSheetUrls: [
              `https://res.cloudinary.com/demo/image/upload/v1/qurix/answer-sheets/pending-${i}.jpg`,
            ],
          },
        ],
      }))
    );

    await Result.insertMany(
      pendingAttempts.map((a) => ({
        attemptId: a._id,
        testId: test._id,
        userId: student._id,
        domain: "ACADEMIC",
        domain: "ACADEMIC",
      totalMarks: 10,
        obtainedMarks: 0,
        pendingManualCount: 1,
      }))
    );

    const gradedAttempt = await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 101,
      state: "SUBMITTED",
      startedAt: tenDaysAgo,
      expiresAt: tenDaysAgo,
      submittedAt: tenDaysAgo,
      createdAt: tenDaysAgo,
      responses: [
        {
          questionId: qId,
          sectionKey: "SEC_A",
          answerSheetUrls: [
            "https://res.cloudinary.com/demo/image/upload/v1/qurix/answer-sheets/graded-101.jpg",
          ],
        },
      ],
    });

    await Result.create({
      attemptId: gradedAttempt._id,
      testId: test._id,
      userId: student._id,
      domain: "ACADEMIC",
      totalMarks: 10,
      obtainedMarks: 8,
      pendingManualCount: 0,
    });

    const summary = await cleanupExpiredAnswerSheets();
    expect(summary.cleanedAttempts).toBe(1);
    expect(summary.destroyedAssets).toBe(1);
    expect(destroyMock).toHaveBeenCalledWith("qurix/answer-sheets/graded-101", { invalidate: true });

    const updatedGraded = await TestAttempt.findById(gradedAttempt._id).lean();
    expect(updatedGraded.responses[0].answerSheetUrls).toEqual([]);
  });
});
