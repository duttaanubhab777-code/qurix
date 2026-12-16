import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockBulkCheckDuplicates = vi.fn();
const mockListChapters = vi.fn();

vi.mock("../services/question.api.js", () => ({
  questionApi: {
    bulkCheckDuplicates: (...args) => mockBulkCheckDuplicates(...args),
    checkDuplicate: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listChapters: (...args) => mockListChapters(...args),
    createSubject: vi.fn(),
    createChapter: vi.fn(),
    addChapterTopic: vi.fn(),
  },
}));

vi.mock("../services/passage.api.js", () => ({
  passageApi: { create: vi.fn() },
}));

vi.mock("../services/upload.api.js", () => ({
  uploadApi: { uploadQuestionAsset: vi.fn() },
}));

import CodeImportTab from "../pages/Admin/CodeImportTab.jsx";
import { buildPassagePayload } from "../pages/Admin/codeImportSpec.js";

describe("Round 2 Item 2 — Image duplicate detection & asset metadata preservation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockListChapters.mockResolvedValue({
      data: { chapters: [{ _id: "ch1", title: "Kinematics", aliases: [] }] },
    });
  });

  it("preserves sha256, phash, and ocrText in buildPassagePayload", () => {
    const payload = buildPassagePayload({
      index: 0,
      title: "Passage 1",
      text: "Read carefully",
      uploadedAsset: {
        publicId: "qurix/question-assets/p1",
        secureUrl: "https://res.cloudinary.com/demo/image/upload/p1.png",
        sha256: "sha-val",
        phash: "phash-val",
        ocrText: "OCR extracted text",
      },
    });
    expect(payload.content.assets[0]).toMatchObject({
      sha256: "sha-val",
      phash: "phash-val",
      ocrText: "OCR extracted text",
    });
  });

  it("displays POSSIBLE_IMAGE_DUPLICATE badge and side-by-side review in CodeImportTab without blocking", async () => {
    mockBulkCheckDuplicates.mockResolvedValue({
      data: {
        results: [
          {
            index: 0,
            isDuplicate: true,
            status: "POSSIBLE_IMAGE_DUPLICATE",
            similarity: 92,
            reason: "Possible duplicate image (92% perceptual similarity; review manually)",
            matchedQuestionId: "q-img-99",
            matchedPreview: "Existing diagram question in bank",
          },
        ],
      },
    });

    const pack = JSON.stringify({
      schema: "qurix.pack.v1",
      title: "Image Dup Pack",
      defaults: {
        domain: "ACADEMIC",
        subject: "Physics",
        chapter: "Kinematics",
        type: "SINGLE_CORRECT",
      },
      questions: [
        {
          ref: "Q1",
          text: "Find velocity from graph",
          options: [
            { key: "A", text: "10 m/s" },
            { key: "B", text: "20 m/s" },
          ],
          correct: ["A"],
        },
      ],
    });

    render(
      <MemoryRouter>
        <CodeImportTab
          subjects={[{ _id: "sub1", name: "Physics", code: "PHY" }]}
          exams={[]}
        />
      </MemoryRouter>
    );

    const textarea = screen.getByPlaceholderText(/Paste your qurix\.pack\.v1 JSON/i);
    fireEvent.change(textarea, { target: { value: pack } });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Preview Pack/i }));

    await waitFor(() => {
      expect(screen.getByText(/Possible Image Duplicate/i)).toBeTruthy();
      expect(screen.getByText(/Existing diagram question in bank/i)).toBeTruthy();
    });

    // Must never block automatically — upload button stays enabled (1 selected)
    const uploadBtn = screen.getByRole("button", { name: /Upload 1 Questions/i });
    expect(uploadBtn.disabled).toBe(false);
  });
});
