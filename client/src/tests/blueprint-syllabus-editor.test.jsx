import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AdminExamsBlueprintsPage from "../pages/Admin/console/AdminExamsBlueprintsPage.jsx";
import { catalogueApi } from "../services/catalogue.api.js";
import { testApi } from "../services/test.api.js";

vi.mock("../context/ToastContext.jsx", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listExams: vi.fn(),
    createExam: vi.fn(),
    listSubjects: vi.fn(),
    listChapters: vi.fn(),
  },
}));

vi.mock("../services/test.api.js", () => ({
  testApi: {
    listBlueprints: vi.fn(),
    createBlueprint: vi.fn(),
    updateBlueprint: vi.fn(),
    updateBlueprintStatus: vi.fn(),
    deleteBlueprint: vi.fn(),
    listTests: vi.fn(),
  },
}));

const MOCK_EXAMS = [
  { _id: "ex1", name: "JEE Main", code: "JEE_MAIN", category: "COMPETITIVE" },
  { _id: "ex2", name: "WBJEE", code: "WBJEE", category: "COMPETITIVE" },
];

const MOCK_SUBJECTS = [
  { _id: "sub_math", name: "Mathematics", code: "MATH" },
  { _id: "sub_phy", name: "Physics", code: "PHY" },
];

const MOCK_CHAPTERS = [
  { _id: "ch_log", title: "Basic Mathematics and Logarithm", subjectId: "sub_math" },
  { _id: "ch_quad", title: "Quadratic Equations", subjectId: "sub_math" },
  { _id: "ch_kin", title: "Kinematics", subjectId: "sub_phy" },
];

describe("Admin Blueprint Multi-Section & Syllabus Editor (Mobile + Desktop)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    catalogueApi.listExams.mockResolvedValue({ data: { exams: MOCK_EXAMS } });
    catalogueApi.listSubjects.mockResolvedValue({ data: { subjects: MOCK_SUBJECTS } });
    catalogueApi.listChapters.mockResolvedValue({ data: { chapters: MOCK_CHAPTERS } });
    testApi.listTests.mockResolvedValue({ data: { tests: [] } });
    testApi.createBlueprint.mockResolvedValue({ data: { blueprint: { _id: "bp_new" } } });
    testApi.updateBlueprint.mockResolvedValue({ data: { blueprint: { _id: "bp1" } } });
  });

  it("creates a multi-section blueprint with selected subjects, specific chapters, and computed totalMarks", async () => {
    testApi.listBlueprints.mockResolvedValue({ data: { blueprints: [] } });

    render(<AdminExamsBlueprintsPage />);
    await waitFor(() => expect(testApi.listBlueprints).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /New Blueprint/i }));
    fireEvent.change(screen.getByLabelText(/Blueprint Title/i), {
      target: { value: "JEE Math + Physics Sprint" },
    });

    // Select Mathematics subject in Section 1
    fireEvent.click(screen.getByRole("button", { name: /^Mathematics$/i }));

    // Only Math chapters should be visible; select "Basic Mathematics and Logarithm"
    expect(screen.getByText("Basic Mathematics and Logarithm")).toBeTruthy();
    expect(screen.queryByText("Kinematics")).toBeNull();
    fireEvent.click(screen.getByLabelText(/Basic Mathematics and Logarithm/i));

    // Add Section 2
    fireEvent.click(screen.getByRole("button", { name: /Add Section/i }));

    // Section 2 defaults to 10 questions x 4 marks = 40; Section 1 is 30 x 4 = 120 -> total 160
    const phyButtons = screen.getAllByRole("button", { name: /^Physics$/i });
    fireEvent.click(phyButtons[phyButtons.length - 1]);

    // Select Kinematics in Section 2
    fireEvent.click(screen.getByLabelText(/Kinematics/i));

    fireEvent.click(screen.getByRole("button", { name: /Create Blueprint/i }));

    await waitFor(() => expect(testApi.createBlueprint).toHaveBeenCalledTimes(1));
    const payload = testApi.createBlueprint.mock.calls[0][0];

    expect(payload.sections).toHaveLength(2);
    expect(payload.sections[0].selectionRules.subjectIds).toEqual(["sub_math"]);
    expect(payload.sections[0].selectionRules.chapterIds).toEqual(["ch_log"]);
    expect(payload.sections[1].selectionRules.subjectIds).toEqual(["sub_phy"]);
    expect(payload.sections[1].selectionRules.chapterIds).toEqual(["ch_kin"]);
    expect(payload.totalMarks).toBe(
      payload.sections[0].questionCount * payload.sections[0].marking.positive +
        payload.sections[1].questionCount * payload.sections[1].marking.positive
    );
  });

  it("preserves all existing sections and allows adding a new chapter when editing a blueprint", async () => {
    testApi.listBlueprints.mockResolvedValue({
      data: {
        blueprints: [
          {
            _id: "bp1",
            title: "WBJEE Full Syllabus",
            code: "WBJEE_FULL",
            domain: "ACADEMIC",
            status: "PUBLISHED",
            version: 1,
            examId: { _id: "ex2", name: "WBJEE", code: "WBJEE" },
            durationSeconds: 7200,
            totalMarks: 100,
            sections: [
              {
                key: "MATH_SEC",
                title: "Mathematics",
                order: 1,
                questionCount: 20,
                selectionRules: {
                  subjectIds: ["sub_math"],
                  chapterIds: ["ch_log"],
                  questionTypes: ["SINGLE_CORRECT"],
                },
                marking: { positive: 2, negative: 0.5, partial: 0, strategy: "EXACT_MATCH" },
              },
              {
                key: "PHY_SEC",
                title: "Physics",
                order: 2,
                questionCount: 15,
                selectionRules: {
                  subjectIds: ["sub_phy"],
                  chapterIds: [],
                  questionTypes: ["SINGLE_CORRECT", "MULTIPLE_CORRECT"],
                },
                marking: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
              },
            ],
          },
        ],
      },
    });

    render(<AdminExamsBlueprintsPage />);
    await waitFor(() => expect(screen.getByText("WBJEE Full Syllabus")).toBeTruthy());

    // Open Edit
    fireEvent.click(screen.getByRole("button", { name: /^Edit$/i }));

    // Published notice banner should be visible
    expect(screen.getByText(/new Draft version/i)).toBeTruthy();

    // Both sections should be preserved (not wiped to 1 section)
    expect(screen.getByDisplayValue("MATH_SEC")).toBeTruthy();
    expect(screen.getByDisplayValue("PHY_SEC")).toBeTruthy();

    // Add Quadratic Equations to Section 1
    fireEvent.click(screen.getByLabelText(/Quadratic Equations/i));

    // Save
    fireEvent.click(screen.getByRole("button", { name: /Save Blueprint/i }));

    await waitFor(() => expect(testApi.updateBlueprint).toHaveBeenCalledTimes(1));
    const [bpId, payload] = testApi.updateBlueprint.mock.calls[0];
    expect(bpId).toBe("bp1");
    expect(payload.examId).toBe("ex2");
    expect(payload.totalMarks).toBe(100);
    expect(payload.sections).toHaveLength(2);
    expect(payload.sections[0].selectionRules.chapterIds).toEqual(["ch_log", "ch_quad"]);
    expect(payload.sections[1].key).toBe("PHY_SEC");
    expect(payload.sections[1].selectionRules.subjectIds).toEqual(["sub_phy"]);
    expect(payload.sections[1].selectionRules.chapterIds).toEqual([]);
  });
});
