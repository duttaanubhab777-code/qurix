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
    listTests: vi.fn(),
  },
}));

const ALLOWED_SERVER_EXAM_CATEGORIES = ["BOARD", "COMPETITIVE", "OTHER"];

describe("Bug #18 — Admin Create Exam uses valid server categories (BOARD, COMPETITIVE, OTHER)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    catalogueApi.listExams.mockResolvedValue({ data: { exams: [] } });
    testApi.listBlueprints.mockResolvedValue({ data: { blueprints: [] } });
    testApi.listTests.mockResolvedValue({ data: { tests: [] } });
    catalogueApi.createExam.mockResolvedValue({ data: { exam: { _id: "ex1" } } });
  });

  it("submits a valid server exam category by default instead of ENTRANCE", async () => {
    render(<AdminExamsBlueprintsPage />);
    await waitFor(() => expect(catalogueApi.listExams).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /New Exam/i }));
    fireEvent.change(screen.getByLabelText(/Exam Name/i), { target: { value: "WBJEE 2026" } });
    fireEvent.change(screen.getByLabelText(/Short Code/i), { target: { value: "WBJEE" } });
    fireEvent.click(screen.getByRole("button", { name: /Create Exam/i }));

    await waitFor(() => expect(catalogueApi.createExam).toHaveBeenCalledTimes(1));
    const payload = catalogueApi.createExam.mock.calls[0][0];
    expect(ALLOWED_SERVER_EXAM_CATEGORIES).toContain(payload.category);
  });
});
