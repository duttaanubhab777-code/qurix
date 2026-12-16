import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();
const mockCreateQuestion = vi.fn();

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({ isAdmin: true, user: { _id: "admin1", role: "ADMIN" } }),
}));

vi.mock("../context/ToastContext.jsx", () => ({
  useToast: () => ({
    error: (...args) => mockToastError(...args),
    success: (...args) => mockToastSuccess(...args),
    info: vi.fn(),
  }),
}));

vi.mock("../services/passage.api.js", () => ({
  passageApi: {
    list: vi.fn().mockResolvedValue({
      data: {
        passages: [
          {
            _id: "p1",
            title: "Motion Passage",
            content: { text: "A particle moves along x-axis." },
            subjectId: { _id: "s1", name: "Physics" },
            chapterId: { _id: "c1", title: "Kinematics" },
            difficulty: "MEDIUM",
            language: "EN",
            questionCount: 0,
            questions: [],
          },
        ],
        pagination: { total: 1 },
      },
    }),
  },
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listSubjects: vi.fn().mockResolvedValue({ data: { subjects: [{ _id: "s1", name: "Physics" }] } }),
    listChapters: vi.fn().mockResolvedValue({ data: { chapters: [{ _id: "c1", title: "Kinematics" }] } }),
  },
}));

vi.mock("../services/question.api.js", () => ({
  questionApi: {
    create: (...args) => mockCreateQuestion(...args),
    list: vi.fn().mockResolvedValue({ data: { questions: [] } }),
  },
}));

vi.mock("../services/upload.api.js", () => ({
  uploadApi: { uploadQuestionAsset: vi.fn() },
}));

import AdminPassagesPage from "../pages/Admin/console/AdminPassagesPage.jsx";

describe("Round 2 Item 5 — Passage questions do not pre-select A", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("starts with no correct option selected and requires selecting one before saving", async () => {
    render(
      <MemoryRouter>
        <AdminPassagesPage />
      </MemoryRouter>
    );

    const addQBtn = await screen.findByRole("button", { name: /Add Question/i });
    fireEvent.click(addQBtn);

    const stemInput = await screen.findByPlaceholderText(/Write the question based on the passage/i);
    fireEvent.change(stemInput, { target: { value: "What is the acceleration?" } });

    const optionInputs = screen.getAllByPlaceholderText(/Option [A-D]/i);
    fireEvent.change(optionInputs[0], { target: { value: "2 m/s^2" } });
    fireEvent.change(optionInputs[1], { target: { value: "4 m/s^2" } });

    const saveBtn = screen.getByRole("button", { name: /Save & Add Another/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        expect.stringMatching(/tap at least one option letter/i)
      );
    });
    expect(mockCreateQuestion).not.toHaveBeenCalled();
  });
});
