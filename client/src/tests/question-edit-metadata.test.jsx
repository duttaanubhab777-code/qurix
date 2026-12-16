import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const {
  mockGetById,
  mockUpdate,
  mockListSubjects,
  mockListExams,
  mockListChapters,
} = vi.hoisted(() => ({
  mockGetById: vi.fn(),
  mockUpdate: vi.fn(),
  mockListSubjects: vi.fn(),
  mockListExams: vi.fn(),
  mockListChapters: vi.fn(),
}));

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { _id: "u1", fullName: "Admin User", role: "ADMIN" },
    isAdmin: true,
  }),
}));

vi.mock("../services/question.api.js", () => ({
  questionApi: {
    getById: mockGetById,
    update: mockUpdate,
    create: vi.fn(),
    checkDuplicate: vi.fn().mockResolvedValue({ data: { isDuplicate: false } }),
    list: vi.fn().mockResolvedValue({ data: { questions: [] } }),
  },
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listSubjects: mockListSubjects,
    listExams: mockListExams,
    listChapters: mockListChapters,
  },
}));

vi.mock("../services/upload.api.js", () => ({
  uploadApi: {
    uploadQuestionAsset: vi.fn(),
    deleteQuestionAsset: vi.fn(),
    parseOcrDocument: vi.fn(),
    parseQuestionText: vi.fn(),
  },
}));

vi.mock("../services/attempt.api.js", () => ({
  attemptApi: { listPendingGrading: vi.fn().mockResolvedValue({ data: { attempts: [] } }) },
}));

vi.mock("../components/common/MathText.jsx", () => ({
  default: ({ text }) => <span>{text}</span>,
}));

import AdminPage from "../pages/Admin/AdminPage.jsx";

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe("Question Edit Metadata Preservation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("preserves exams, tags, classLevels, term, and PYQ when exams & chapters load after getById", async () => {
    const examsDeferred = deferred();
    const chaptersDeferred = deferred();

    mockListSubjects.mockResolvedValue({
      data: {
        subjects: [{ _id: "sub-phy", name: "Physics", code: "PHY" }],
      },
    });
    mockListExams.mockReturnValue(examsDeferred.promise);
    mockListChapters.mockReturnValue(chaptersDeferred.promise);

    mockGetById.mockResolvedValue({
      data: {
        question: {
          _id: "q-edit-1",
          domain: "ACADEMIC",
          subjectId: { _id: "sub-phy", name: "Physics", code: "PHY" },
          chapterId: { _id: "chap-kin", title: "Kinematics", term: "SEM_2" },
          topicSlug: "",
          type: "SINGLE_CORRECT",
          difficulty: "HARD",
          nature: "NUMERICAL_HEAVY",
          language: "EN",
          status: "APPROVED",
          estimatedTimeSec: 150,
          tags: ["kinematics", "graph-based"],
          academic: {
            classLevels: ["11"],
            examIds: [
              { _id: "ex-wbjee", name: "WBJEE", code: "WBJEE" },
              { _id: "ex-jee", name: "JEE Main", code: "JEE_MAIN" },
            ],
            term: "SEM_1",
          },
          source: {
            isPyq: true,
            examCode: "WBJEE",
            year: 2023,
            shift: "Shift 1",
            reference: "WBJEE 2023",
          },
          content: { text: "A particle moves along x-axis.", assets: [] },
          options: [
            { key: "A", content: { text: "10 m/s", assets: [] } },
            { key: "B", content: { text: "20 m/s", assets: [] } },
          ],
          answer: { correctOptions: ["B"] },
          marks: { positive: 2, negative: 0.5, partial: 0, strategy: "EXACT_MATCH" },
          solution: { hint: "", content: { text: "v = dx/dt", assets: [] } },
        },
      },
    });

    mockUpdate.mockResolvedValue({
      data: { question: { _id: "q-edit-1", status: "APPROVED" } },
    });

    render(
      <MemoryRouter initialEntries={["/admin?edit=q-edit-1"]}>
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    );

    // Wait for question edit banner to appear
    await screen.findByText(/Editing existing question/i);

    // Now resolve exams & chapters AFTER getById completed (simulating slow catalogue)
    examsDeferred.resolve({
      data: {
        exams: [
          { _id: "ex-jee", name: "JEE Main", code: "JEE_MAIN" },
          { _id: "ex-wbjee", name: "WBJEE", code: "WBJEE" },
          { _id: "ex-neet", name: "NEET UG", code: "NEET_UG" },
        ],
      },
    });
    chaptersDeferred.resolve({
      data: {
        chapters: [
          {
            _id: "chap-kin",
            title: "Kinematics",
            classLevels: ["11", "12"],
            term: "SEM_2",
            topics: [],
          },
        ],
      },
    });

    // Wait for exams chips to render (More Options should auto-open in edit mode)
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "WBJEE", pressed: true })).toBeTruthy();
      expect(screen.getByRole("button", { name: "JEE Main", pressed: true })).toBeTruthy();
    });

    // NEET UG should NOT be pressed
    const neetButtons = screen.getAllByRole("button", { name: "NEET UG" });
    const neetTagChip = neetButtons.find((b) => b.getAttribute("aria-pressed") !== null);
    expect(neetTagChip?.getAttribute("aria-pressed")).toBe("false");

    // Tags input must still hold the question's tags
    const tagsInput = screen.getByPlaceholderText(/high-weightage, formula, tricky/i);
    expect(tagsInput.value).toBe("kinematics, graph-based");

    // Edit summary banner should display the question's exams and tags together
    const summaryBanner = screen.getByTestId("edit-metadata-summary");
    expect(within(summaryBanner).getByText(/Exam: WBJEE/)).toBeTruthy();
    expect(within(summaryBanner).getByText(/#kinematics/)).toBeTruthy();

    // Submit update and verify payload keeps both exams and tags
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Update Question/i }));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    const [updatedId, payload] = mockUpdate.mock.calls[0];
    expect(updatedId).toBe("q-edit-1");
    expect(payload.academic.examIds).toEqual(["ex-wbjee", "ex-jee"]);
    expect(payload.academic.classLevels).toEqual(["11"]);
    expect(payload.academic.term).toBe("SEM_1");
    expect(payload.tags).toEqual(["kinematics", "graph-based"]);
    expect(payload.source.isPyq).toBe(true);
    expect(payload.source.examCode).toBe("WBJEE");
  });

  it("clears selectedExamIds when editing a question that has no examIds", async () => {
    mockListSubjects.mockResolvedValue({
      data: { subjects: [{ _id: "sub-phy", name: "Physics", code: "PHY" }] },
    });
    mockListExams.mockResolvedValue({
      data: {
        exams: [
          { _id: "ex-jee", name: "JEE Main", code: "JEE_MAIN" },
          { _id: "ex-wbjee", name: "WBJEE", code: "WBJEE" },
        ],
      },
    });
    mockListChapters.mockResolvedValue({
      data: { chapters: [{ _id: "chap-1", title: "Units", classLevels: ["11"], topics: [] }] },
    });

    mockGetById.mockResolvedValue({
      data: {
        question: {
          _id: "q-no-exam",
          domain: "ACADEMIC",
          subjectId: "sub-phy",
          chapterId: "chap-1",
          type: "SINGLE_CORRECT",
          difficulty: "EASY",
          language: "EN",
          status: "DRAFT",
          tags: ["custom-tag"],
          academic: { classLevels: ["11"], examIds: [] },
          source: { isPyq: false },
          content: { text: "Sample question?", assets: [] },
          options: [
            { key: "A", content: { text: "Opt A", assets: [] } },
            { key: "B", content: { text: "Opt B", assets: [] } },
          ],
          answer: { correctOptions: ["A"] },
          marks: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
          solution: { hint: "", content: { text: "", assets: [] } },
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/admin?edit=q-no-exam"]}>
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    );

    await screen.findByText(/Editing existing question/i);

    await waitFor(() => {
      const jeeChip = screen
        .getAllByRole("button", { name: "JEE Main" })
        .find((b) => b.getAttribute("aria-pressed") !== null && !b.className.includes("rounded-2xl"));
      expect(jeeChip?.getAttribute("aria-pressed")).toBe("false");
    });
  });
});
