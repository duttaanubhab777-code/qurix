import { describe, it, expect, vi, beforeEach } from "vitest";

const mockUploadBuffer = vi.fn();

vi.mock("../../src/services/upload.service.js", () => ({
  uploadBufferToCloudinary: (...args) => mockUploadBuffer(...args),
  assertCanDeleteQuestionAsset: vi.fn(),
  destroyCloudinaryAsset: vi.fn(),
  cleanupExpiredAnswerSheets: vi.fn(),
  createOcrJob: vi.fn(),
  getOcrJobStatus: vi.fn(),
  parsePastedQuestionText: vi.fn(),
}));

import { uploadQuestionAsset } from "../../src/controllers/upload.controller.js";

describe("Round 2 Item 2 — uploadQuestionAsset enables OCR extraction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUploadBuffer.mockResolvedValue({
      publicId: "qurix/question-assets/img1",
      secureUrl: "https://res.cloudinary.com/demo/image/upload/img1.png",
      sha256: "abc123",
      phash: "ff00ff00",
      ocrText: "Find the equivalent resistance",
    });
  });

  it("passes extractOcrText: true to uploadBufferToCloudinary", async () => {
    const req = {
      file: { buffer: Buffer.from("fake-image") },
      body: {},
      user: { id: "admin1" },
    };
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };

    await uploadQuestionAsset(req, res);

    expect(mockUploadBuffer).toHaveBeenCalledWith(
      expect.objectContaining({
        folder: "qurix/question-assets",
        extractOcrText: true,
      })
    );
  });
});
