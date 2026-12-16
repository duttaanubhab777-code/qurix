import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AdminExamsBlueprintsPage from "../pages/Admin/console/AdminExamsBlueprintsPage.jsx";
import { catalogueApi } from "../services/catalogue.api.js";
import { testApi } from "../services/test.api.js";

vi.mock("../context/ToastContext.jsx", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listExams: vi.fn(),
    createExam: vi.fn(),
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

describe("Bug #19 — Admin Blueprint Publish/Archive/Edit/Delete controls & real Test status badge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    catalogueApi.listExams.mockResolvedValue({ data: { exams: [] } });
    testApi.listBlueprints.mockResolvedValue({
      data: {
        blueprints: [
          {
            _id: "bp1",
            title: "WBJEE Physics Draft",
            code: "WBJEE_PHY",
            domain: "ACADEMIC",
            status: "DRAFT",
            durationSeconds: 3600,
            totalMarks: 120,
            sections: [{ key: "SECTION_A", title: "Section A", questionCount: 30 }],
          },
        ],
      },
    });
    testApi.listTests.mockResolvedValue({
      data: {
        tests: [
          {
            _id: "t1",
            title: "Private Draft Test",
            domain: "ACADEMIC",
            totalMarks: 40,
            durationSeconds: 1800,
            status: "DRAFT",
            isPublic: false,
          },
          {
            _id: "t2",
            title: "Archived Test",
            domain: "ACADEMIC",
            totalMarks: 40,
            durationSeconds: 1800,
            status: "ARCHIVED",
            isPublic: false,
          },
        ],
      },
    });
    testApi.updateBlueprintStatus.mockResolvedValue({ data: { blueprint: { _id: "bp1", status: "PUBLISHED" } } });
    testApi.deleteBlueprint.mockResolvedValue({ data: {} });
  });

  it("renders Publish, Edit, and Delete controls on blueprint cards and calls API on click", async () => {
    render(<AdminExamsBlueprintsPage />);
    await waitFor(() => expect(screen.getByText("WBJEE Physics Draft")).toBeTruthy());

    const publishBtn = screen.getByRole("button", { name: /^Publish$/i });
    fireEvent.click(publishBtn);
    await waitFor(() =>
      expect(testApi.updateBlueprintStatus).toHaveBeenCalledWith("bp1", "PUBLISHED")
    );

    expect(screen.getByRole("button", { name: /^Edit$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Delete$/i })).toBeTruthy();
  });

  it("reads real test status/isPublic fields instead of non-existent isPublished", async () => {
    render(<AdminExamsBlueprintsPage />);
    await waitFor(() => expect(testApi.listTests).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("tab", { name: /Tests/i }));
    await waitFor(() => expect(screen.getByText("Private Draft Test")).toBeTruthy());

    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Archived")).toBeTruthy();
  });
});
