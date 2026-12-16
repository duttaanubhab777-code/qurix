import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import mongoose from "mongoose";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { UploadAsset } from "../../src/models/upload.model.js";
import { saveResponse } from "../../src/services/attempt.service.js";
import * as cloudinaryConfig from "../../src/config/cloudinary.js";
import { cleanupExpiredAnswerSheets } from "../../src/services/upload.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";

describe("Phase 1 Bug #3 — Answer-sheet URL ownership & Cloudinary destroy scope", () => {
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

  const setupAttempt = async () => {
    const { user: student } = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const qId = new mongoose.Types.ObjectId();
    const test = await Test.create({
      title: "Subjective Security Test",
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
          contentSnapshot: { text: "Prove Pythagoras theorem.", assets: [] },
          optionsSnapshot: [],
          answerSnapshot: { correctOptions: [], textAnswer: "Proof..." },
          marksSnapshot: { positive: 10, negative: 0, partial: 0, strategy: "MANUAL" },
        },
      ],
    });

    const attempt = await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 1,
      state: "IN_PROGRESS",
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 1800 * 1000),
    });

    return { student, test, attempt, qId };
  };

  it("strips arbitrary or question-asset URLs in answerSheetUrls with warning without losing textAnswer", async () => {
    const { student, attempt, qId } = await setupAttempt();

    const res = await saveResponse(attempt._id.toString(), student._id.toString(), {
      questionId: qId.toString(),
      textAnswer: "Derived F = ma",
      answerSheetUrls: [
        "https://res.cloudinary.com/demo/image/upload/v123/qurix/question-assets/diagram.png",
      ],
    });
    expect(res.saved).toBe(true);
    expect(res.response.answerSheetUrls).toEqual([]);
    expect(res.response.textAnswer).toBe("Derived F = ma");
    expect(res.warnings?.[0]).toMatch(/Ignored invalid or expired answer sheet URL/i);
  });

  it("accepts answerSheetUrls only when uploaded by the same user for the same attempt", async () => {
    const { student, attempt, qId } = await setupAttempt();
    const ownUrl =
      "https://res.cloudinary.com/demo/image/upload/v123/qurix/answer-sheets/student-sheet-1.jpg";

    await UploadAsset.create({
      uploadedBy: student._id,
      attemptId: attempt._id,
      questionId: qId,
      publicId: "qurix/answer-sheets/student-sheet-1",
      secureUrl: ownUrl,
      resourceType: "IMAGE",
    });

    const res = await saveResponse(attempt._id.toString(), student._id.toString(), {
      questionId: qId.toString(),
      answerSheetUrls: [ownUrl],
    });
    expect(res.saved).toBe(true);
    expect(res.response.answerSheetUrls).toEqual([ownUrl]);
  });

  it("cleanupExpiredAnswerSheets destroys ONLY qurix/answer-sheets/ public IDs", async () => {
    const { student, test, qId } = await setupAttempt();
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);

    await TestAttempt.create({
      testId: test._id,
      userId: student._id,
      attemptNumber: 2,
      state: "SUBMITTED",
      startedAt: eightDaysAgo,
      expiresAt: eightDaysAgo,
      submittedAt: eightDaysAgo,
      createdAt: eightDaysAgo,
      responses: [
        {
          questionId: qId,
          sectionKey: "SEC_A",
          answerSheetUrls: [
            "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/do-not-delete.png",
            "https://res.cloudinary.com/demo/image/upload/v1/qurix/answer-sheets/safe-to-delete.jpg",
          ],
        },
      ],
    });

    vi.spyOn(cloudinaryConfig, "isCloudinaryConfigured").mockReturnValue(true);
    const destroySpy = vi
      .spyOn(cloudinaryConfig.cloudinary.uploader, "destroy")
      .mockResolvedValue({ result: "ok" });

    const summary = await cleanupExpiredAnswerSheets();
    expect(summary.destroyedAssets).toBe(1);
    expect(destroySpy).toHaveBeenCalledTimes(1);
    expect(destroySpy).toHaveBeenCalledWith("qurix/answer-sheets/safe-to-delete", {
      invalidate: true,
    });
  });
});
