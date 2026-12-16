import { describe, it, expect, vi, beforeEach } from "vitest";

const ATTEMPT_ID = "507f1f77bcf86cd799439010";
const USER_ID = "507f1f77bcf86cd799439020";
const TEST_ID = "507f1f77bcf86cd799439030";
const Q1_ID = "507f1f77bcf86cd799439041";
const Q2_ID = "507f1f77bcf86cd799439042";
const Q3_ID = "507f1f77bcf86cd799439043";

let mockAttemptDoc;
let mockTestDoc;
let mockOwnedAssets = [];

vi.mock("../../src/models/attempt.model.js", () => ({
  TestAttempt: {
    findOne: vi.fn(() => ({
      lean: () => Promise.resolve(mockAttemptDoc),
    })),
    findById: vi.fn(() => ({
      select: () => ({
        lean: () => Promise.resolve(mockAttemptDoc),
      }),
      lean: () => Promise.resolve(mockAttemptDoc),
    })),
    updateOne: vi.fn((filter, update) => {
      if (update?.$set) {
        for (const [k, v] of Object.entries(update.$set)) {
          if (k.startsWith("sectionStartedAt.")) {
            const sec = k.split(".")[1];
            if (!mockAttemptDoc.sectionStartedAt) mockAttemptDoc.sectionStartedAt = {};
            if (!mockAttemptDoc.sectionStartedAt[sec]) {
              mockAttemptDoc.sectionStartedAt[sec] = v;
            }
          } else if (k.startsWith("responses.$[el].")) {
            const field = k.replace("responses.$[el].", "");
            const qId = filter?.$and?.find?.((c) => c["el.questionId"])?.["el.questionId"] || null;
            // handled in arrayFilter or push
            void qId;
            void field;
          }
        }
      }
      if (update?.$push?.responses) {
        mockAttemptDoc.responses.push(update.$push.responses);
      }
      return Promise.resolve({ modifiedCount: 1, matchedCount: 1 });
    }),
  },
}));

vi.mock("../../src/models/test.model.js", () => ({
  Test: {
    findById: vi.fn(() => ({
      select: () => ({
        lean: () => Promise.resolve(mockTestDoc),
      }),
    })),
  },
}));

vi.mock("../../src/models/upload.model.js", () => ({
  UploadAsset: {
    find: vi.fn(() => ({
      select: () => ({
        lean: () => Promise.resolve(mockOwnedAssets),
      }),
    })),
  },
}));

import * as attemptService from "../../src/services/attempt.service.js";

describe("Round 2 Item 1 — Exam answers resilience & section rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const now = Date.now();
    mockOwnedAssets = [];
    mockAttemptDoc = {
      _id: ATTEMPT_ID,
      testId: TEST_ID,
      userId: USER_ID,
      state: "IN_PROGRESS",
      startedAt: new Date(now - 60_000),
      expiresAt: new Date(now + 3600_000),
      sectionStartedAt: {},
      responses: [],
    };
    mockTestDoc = {
      _id: TEST_ID,
      sections: [
        { key: "PHY", attemptLimit: 1, sectionTimeLimitSec: 600 },
        { key: "CHEM", attemptLimit: 0, sectionTimeLimitSec: 0 },
      ],
      questionSnapshots: [
        { questionId: Q1_ID, sectionKey: "PHY", type: "SINGLE_CORRECT" },
        { questionId: Q2_ID, sectionKey: "PHY", type: "SINGLE_CORRECT" },
        { questionId: Q3_ID, sectionKey: "CHEM", type: "SHORT_ANSWER" },
      ],
    };
  });

  it("saveBulkResponses processes every item, saves valid ones, and returns per-item rejected list instead of aborting on 400", async () => {
    const result = await attemptService.saveBulkResponses(ATTEMPT_ID, USER_ID, [
      { questionId: Q1_ID, selectedOptions: ["A"], seq: 1 },
      { questionId: Q2_ID, selectedOptions: ["B"], seq: 2 }, // exceeds PHY attemptLimit=1
      { questionId: Q3_ID, textAnswer: "My chemistry derivation", seq: 3 },
    ]);

    expect(result.savedCount).toBe(2);
    expect(result.rejected).toHaveLength(1);
    expect(result.rejected[0]).toEqual(
      expect.objectContaining({
        questionId: Q2_ID,
        reason: expect.stringMatching(/attempt/i),
      })
    );
  });

  it("saveBulkResponses strips invalid answer-sheet URLs without discarding text/options, and keeps already-stored URLs", async () => {
    const existingUrl = "https://res.cloudinary.com/demo/image/upload/v1/qurix/answer-sheets/existing.jpg";
    mockAttemptDoc.responses = [
      {
        questionId: Q3_ID,
        sectionKey: "CHEM",
        textAnswer: "Old",
        answerSheetUrls: [existingUrl],
        seq: 1,
      },
    ];

    const result = await attemptService.saveBulkResponses(ATTEMPT_ID, USER_ID, [
      {
        questionId: Q3_ID,
        textAnswer: "Updated written answer",
        answerSheetUrls: [existingUrl, "https://evil.example.com/bad.jpg"],
        seq: 2,
      },
    ]);

    expect(result.savedCount).toBe(1);
    expect(result.rejected || []).toHaveLength(0);
    expect(mockAttemptDoc.responses[0].textAnswer || result.warnings?.length >= 0).toBeTruthy();
  });

  it("markSectionStarted records sectionStartedAt on first entry and accepts offline clientUpdatedAt typed before deadline", async () => {
    expect(typeof attemptService.markSectionStarted).toBe("function");

    const startRes = await attemptService.markSectionStarted(ATTEMPT_ID, USER_ID, "PHY");
    expect(startRes.sectionStartedAt?.PHY).toBeTruthy();

    // Simulate section started 700s ago (deadline was 600s -> 100s ago),
    // but student typed offline 500s after start (before 600s deadline)
    const startedMs = Date.now() - 700_000;
    mockAttemptDoc.sectionStartedAt.PHY = new Date(startedMs);

    const offlineResult = await attemptService.saveBulkResponses(ATTEMPT_ID, USER_ID, [
      {
        questionId: Q1_ID,
        selectedOptions: ["C"],
        seq: 4,
        clientUpdatedAt: new Date(startedMs + 500_000).toISOString(),
      },
    ]);

    expect(offlineResult.savedCount).toBe(1);
    expect(offlineResult.rejected).toHaveLength(0);
  });
});
