import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockCreateQuestion = vi.fn();
const mockBulkCheckDuplicates = vi.fn();
const mockListChapters = vi.fn();

vi.mock("../services/question.api.js", () => ({
  questionApi: {
    bulkCheckDuplicates: (...args) => mockBulkCheckDuplicates(...args),
    checkDuplicate: vi.fn(),
    create: (...args) => mockCreateQuestion(...args),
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

import BulkImportTab from "../pages/Admin/BulkImportTab.jsx";
import CodeImportTab from "../pages/Admin/CodeImportTab.jsx";

describe("Bulk Upload — Animated background activity panel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockListChapters.mockResolvedValue({
      data: { chapters: [{ _id: "ch1", title: "Kinematics", aliases: [] }] },
    });
  });

  it("BulkImportTab shows animated multi-step background activity during ocrLoading", () => {
    render(
      <MemoryRouter>
        <BulkImportTab
          profilePicker={null}
          syllabusPicker={null}
          lockedBar={null}
          domain="ACADEMIC"
          ocrLang="eng"
          setOcrLang={vi.fn()}
          ocrLoading={true}
          ocrResult={null}
          handleOcrFileChange={vi.fn()}
          selectedCands={new Set()}
          setSelectedCands={vi.fn()}
          savedCands={new Set()}
          candidateChecks={{}}
          toggleCandidate={vi.fn()}
          loadCandidateIntoStudio={vi.fn()}
          onUpdateCandidate={vi.fn()}
          onRemoveCandidate={vi.fn()}
          bulk={{ running: false, done: 0, total: 0, saved: 0, failed: 0 }}
          saveSelectedCandidates={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByTestId("bulk-activity-panel")).toBeTruthy();
    expect(screen.getByText(/Uploading & queuing file/i)).toBeTruthy();
    expect(screen.getByText(/Extracting text & equations/i)).toBeTruthy();
  });

  it("CodeImportTab shows animated live background activity while uploading questions", async () => {
    mockBulkCheckDuplicates.mockResolvedValue({
      data: { results: [{ index: 0, isDuplicate: false, status: "CLEAN" }] },
    });
    let resolveCreate;
    mockCreateQuestion.mockImplementation(
      () => new Promise((resolve) => {
        resolveCreate = resolve;
      })
    );

    const pack = JSON.stringify({
      schema: "qurix.pack.v1",
      title: "Activity Pack",
      defaults: {
        domain: "ACADEMIC",
        subject: "Physics",
        chapter: "Kinematics",
        type: "SINGLE_CORRECT",
      },
      questions: [
        {
          ref: "Q1",
          text: "What is SI unit of force?",
          options: [
            { key: "A", text: "Newton" },
            { key: "B", text: "Joule" },
          ],
          correct: ["A"],
        },
      ],
    });

    render(
      <MemoryRouter>
        <CodeImportTab
          subjects={[{ _id: "s1", name: "Physics", code: "PHY" }]}
          exams={[]}
          onNotice={vi.fn()}
          onCatalogueChanged={vi.fn()}
        />
      </MemoryRouter>
    );

    const textarea = screen.getByPlaceholderText(/Paste your qurix\.pack\.v1 JSON here/i);
    fireEvent.change(textarea, { target: { value: pack } });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Preview Pack/i }));

    const uploadBtn = await screen.findByRole("button", { name: /Upload 1 Questions/i });
    await waitFor(() => expect(uploadBtn.disabled).toBe(false));
    fireEvent.click(uploadBtn);

    expect(await screen.findByTestId("bulk-activity-panel")).toBeTruthy();
    expect(screen.getAllByText(/Saving question 1\/1/i).length).toBeGreaterThan(0);

    resolveCreate({ data: { question: { _id: "q1" } } });
    await waitFor(() => {
      expect(mockCreateQuestion).toHaveBeenCalledTimes(1);
    });
  });
});
