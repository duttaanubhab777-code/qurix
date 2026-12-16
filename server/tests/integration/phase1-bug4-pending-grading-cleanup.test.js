import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import mongoose from "mongoose";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { Result } from "../../src/models/result.model.js";
import * as cloudinaryConfig from "../../src/config/cloudinary.js";
import { cleanupExpiredAnswerSheets } from "../../src/services/upload.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";

describe("Phase 1 Bug #4 — Do not delete expired answer sheets while manual grading is pending", () => {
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

  it("skips attempts with pendingManualCount > 0 and cleans only fully graded attempts", async () => {
    const { user: student } = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const qId = new mongoose.Types.ObjectId();
    const test = await Test.create({
      title: "Manual Grading Test",
      domain: "NON_ACADEMIC",
      categorySlug: "general",
      testKind: "CURATED_PAPER",
      createdBy: student._id,
      durationSeconds: 1800,
      totalMarks: 10,
      isPublic: true,
      questionSnapshots: [
        {
          questionId: qId,
          position: 1,
          sectionKey: "SEC_A",
          type: "LONG_ANSWER",
          difficulty: "MEDIUM",
          contentSnapshot: { text: "Derive E = mc^2.", assets: [] },
          optionsSnapshot: [],
          answerSnapshot: { correctOptions: [], textAnswer: "Derivation" },
          marksSnapshot: { positive: 10, negative: 0, partial: 0, strategy: "MANUAL" },
        },
      ],
    });

    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const pendingSheetUrl =
      "https://res.cloudinary.com/demo/image/upload/v1/qurix/answer-sheets/pending-sheet.jpg";
    const gradedSheetUrl =
      "https://res.cloudinary.com/demo/image/upload/v1/qurix/answer-sheets/graded-sheet.jpg";

    const pendingAttempt = await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 1,
      state: "SUBMITTED",
      startedAt: eightDaysAgo,
      expiresAt: eightDaysAgo,
      submittedAt: eightDaysAgo,
      createdAt: eightDaysAgo,
      responses: [{ questionId: qId, sectionKey: "SEC_A", answerSheetUrls: [pendingSheetUrl] }],
    });

    const gradedAttempt = await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 2,
      state: "SUBMITTED",
      startedAt: eightDaysAgo,
      expiresAt: eightDaysAgo,
      submittedAt: eightDaysAgo,
      createdAt: eightDaysAgo,
      responses: [{ questionId: qId, sectionKey: "SEC_A", answerSheetUrls: [gradedSheetUrl] }],
    });

    await Result.create({
      attemptId: pendingAttempt._id,
      testId: test._id,
      userId: student._id,
      domain: "NON_ACADEMIC",
      totalMarks: 10,
      obtainedMarks: 0,
      percentage: 0,
      pendingManualCount: 1,
    });

    await Result.create({
      attemptId: gradedAttempt._id,
      testId: test._id,
      userId: student._id,
      domain: "NON_ACADEMIC",
      totalMarks: 10,
      obtainedMarks: 8,
      percentage: 80,
      pendingManualCount: 0,
    });

    vi.spyOn(cloudinaryConfig, "isCloudinaryConfigured").mockReturnValue(true);
    const destroySpy = vi
      .spyOn(cloudinaryConfig.cloudinary.uploader, "destroy")
      .mockResolvedValue({ result: "ok" });

    const summary = await cleanupExpiredAnswerSheets();
    expect(summary.cleanedAttempts).toBe(1);
    expect(summary.destroyedAssets).toBe(1);
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(destroySpy).toHaveBeenCalledWith("qurix/answer-sheets/graded-sheet", {
      invalidate: true,
    });

    const reloadedPending = await TestAttempt.findById(pendingAttempt._id).lean();
    const reloadedGraded = await TestAttempt.findById(gradedAttempt._id).lean();
    expect(reloadedPending.responses[0].answerSheetUrls).toEqual([pendingSheetUrl]);
    expect(reloadedGraded.responses[0].answerSheetUrls).toEqual([]);
  });
});
