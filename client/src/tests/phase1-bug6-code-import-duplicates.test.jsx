import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockBulkCheckDuplicates = vi.fn();
const mockUpdate = vi.fn();
const mockCreate = vi.fn();

vi.mock("../services/question.api.js", () => ({
  questionApi: {
    bulkCheckDuplicates: (...args) => mockBulkCheckDuplicates(...args),
    update: (...args) => mockUpdate(...args),
    create: (...args) => mockCreate(...args),
  },
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listChapters: vi.fn().mockResolvedValue({
      data: { chapters: [{ _id: "ch1", title: "Kinematics" }] },
    }),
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

import { catalogueApi } from "../services/catalogue.api.js";
import CodeImportTab from "../pages/Admin/CodeImportTab.jsx";

const TWO_Q_PACK = JSON.stringify({
  schema: "qurix.pack.v1",
  title: "Test Pack",
  defaults: {
    domain: "ACADEMIC",
    subject: "Physics",
    chapter: "Kinematics",
    type: "SINGLE_CORRECT",
  },
  questions: [
    {
      ref: "Q1",
      text: "What is the SI unit of velocity?",
      options: [
        { key: "A", text: "m/s" },
        { key: "B", text: "m/s^2" },
      ],
      correct: ["A"],
    },
    {
      ref: "Q2",
      text: "What is the SI unit of acceleration?",
      options: [
        { key: "A", text: "m/s" },
        { key: "B", text: "m/s^2" },
      ],
      correct: ["B"],
    },
  ],
});

describe("Phase 1 Bug #6 — CodeImportTab only auto-overwrites EXACT_DB duplicates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    catalogueApi.listChapters.mockResolvedValue({
      data: { chapters: [{ _id: "ch1", title: "Kinematics", aliases: [] }] },
    });
    mockUpdate.mockResolvedValue({ data: { question: { _id: "ok" } } });
    mockCreate.mockResolvedValue({ data: { question: { _id: "new" } } });
    mockBulkCheckDuplicates.mockResolvedValue({
      data: {
        results: [
          {
            index: 0,
            isDuplicate: true,
            status: "EXACT_DB",
            similarity: 100,
            reason: "Exact hash match",
            matchedQuestionId: "q-exact-1",
            matchedPreview: "What is the SI unit of velocity?",
          },
          {
            index: 1,
            isDuplicate: true,
            status: "NEAR_DB",
            similarity: 88,
            reason: "Similar wording",
            matchedQuestionId: "q-near-2",
            matchedPreview: "What is the CGS unit of acceleration?",
          },
        ],
      },
    });
  });

  it("does NOT overwrite NEAR_DB when 'Update existing duplicates' is checked without per-question confirmation", async () => {
    render(
      <MemoryRouter>
        <CodeImportTab
          subjects={[{ _id: "sub1", name: "Physics", code: "PHY" }]}
          exams={[]}
        />
      </MemoryRouter>
    );

    const textarea = screen.getByPlaceholderText(/Paste your qurix\.pack\.v1 JSON/i);
    fireEvent.change(textarea, { target: { value: TWO_Q_PACK } });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Preview Pack/i }));

    await waitFor(() => {
      expect(screen.getByText(/Exact Duplicate \(DB\)/i)).toBeTruthy();
      expect(screen.getByText(/Near Duplicate \(DB\)/i)).toBeTruthy();
    });

    const updateDupCheckbox = screen.getByLabelText(/Update.*duplicates/i);
    fireEvent.click(updateDupCheckbox);

    const uploadBtn = screen.getByRole("button", { name: /Upload \d+ Questions/i });
    fireEvent.click(uploadBtn);

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    expect(mockUpdate).toHaveBeenCalledWith("q-exact-1", expect.any(Object));
    expect(mockUpdate).not.toHaveBeenCalledWith("q-near-2", expect.any(Object));
  });

  it("overwrites NEAR_DB only when per-question side-by-side confirmation is explicitly checked", async () => {
    render(
      <MemoryRouter>
        <CodeImportTab
          subjects={[{ _id: "sub1", name: "Physics", code: "PHY" }]}
          exams={[]}
        />
      </MemoryRouter>
    );

    const textarea = screen.getByPlaceholderText(/Paste your qurix\.pack\.v1 JSON/i);
    fireEvent.change(textarea, { target: { value: TWO_Q_PACK } });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Preview Pack/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Confirm overwrite of existing question \(Q2\)/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByLabelText(/Confirm overwrite of existing question \(Q2\)/i));

    const uploadBtn = screen.getByRole("button", { name: /Upload \d+ Questions/i });
    fireEvent.click(uploadBtn);

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith("q-near-2", expect.any(Object));
    });
  });
});

describe("Chapter Mapping & Admin Approval Gate in CodeImportTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    catalogueApi.listChapters.mockResolvedValue({
      data: {
        chapters: [
          {
            _id: "ch-units",
            title: "Units and Measurements",
            aliases: ["Units, Dimensions and Error Analysis"],
          },
        ],
      },
    });
    catalogueApi.createChapter.mockResolvedValue({
      data: { chapter: { _id: "ch-new-rot", title: "Rotational Motion" } },
    });
    mockCreate.mockResolvedValue({ data: { question: { _id: "q-ok" } } });
    mockBulkCheckDuplicates.mockResolvedValue({
      data: {
        results: [{ index: 0, isDuplicate: false, status: "CLEAN", similarity: 0 }],
      },
    });
  });

  it("blocks upload for unmatched chapters until admin selects an existing chapter or clicks Approve & Create Chapter", async () => {
    const unmatchedPack = JSON.stringify({
      schema: "qurix.pack.v1",
      title: "Rotation Pack",
      defaults: {
        domain: "ACADEMIC",
        subject: "Physics",
        chapter: "Rotational Motion",
        type: "SINGLE_CORRECT",
      },
      questions: [
        {
          ref: "Q1",
          text: "Moment of inertia of a solid sphere about its diameter is?",
          options: [
            { key: "A", text: "$\\frac{2}{5}MR^2$" },
            { key: "B", text: "$\\frac{1}{2}MR^2$" },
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
    fireEvent.change(textarea, { target: { value: unmatchedPack } });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Preview Pack/i }));

    await waitFor(() => {
      expect(screen.getByText(/1 Approval Required/i)).toBeTruthy();
    });

    const uploadBtn = screen.getByRole("button", { name: /Upload 1 Questions/i });
    expect(uploadBtn.disabled).toBe(true);
    expect(catalogueApi.createChapter).not.toHaveBeenCalled();

    const approveBtn = screen.getByRole("button", { name: /Approve & Create Chapter/i });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(catalogueApi.createChapter).toHaveBeenCalledWith(
        expect.objectContaining({
          subjectId: "sub1",
          title: "Rotational Motion",
          linkToSubjectBlueprints: true,
        })
      );
      expect(uploadBtn.disabled).toBe(false);
    });

    fireEvent.click(uploadBtn);
    await waitFor(() => {
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          chapterId: "ch-new-rot",
        })
      );
    });
  });

  it("auto-matches incoming chapter via chapter aliases without creating a duplicate", async () => {
    const aliasPack = JSON.stringify({
      schema: "qurix.pack.v1",
      title: "Alias Pack",
      defaults: {
        domain: "ACADEMIC",
        subject: "Physics",
        chapter: "Units, Dimensions and Error Analysis",
        type: "SINGLE_CORRECT",
      },
      questions: [
        {
          ref: "Q1",
          text: "SI unit of force is?",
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
          subjects={[{ _id: "sub1", name: "Physics", code: "PHY" }]}
          exams={[]}
        />
      </MemoryRouter>
    );

    const textarea = screen.getByPlaceholderText(/Paste your qurix\.pack\.v1 JSON/i);
    fireEvent.change(textarea, { target: { value: aliasPack } });
    fireEvent.click(screen.getByRole("button", { name: /Parse & Preview Pack/i }));

    await waitFor(() => {
      expect(screen.getByText("Matched")).toBeTruthy();
    });

    const select = screen.getByLabelText(/Select chapter for Units, Dimensions and Error Analysis/i);
    expect(select.value).toBe("ch-units");
    expect(catalogueApi.createChapter).not.toHaveBeenCalled();
  });
});
