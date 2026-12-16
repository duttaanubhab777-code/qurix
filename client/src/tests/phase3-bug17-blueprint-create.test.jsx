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

describe("Bug #17 — Admin create blueprint sends valid server schema (code, selectionRules.questionTypes, marking)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    catalogueApi.listExams.mockResolvedValue({ data: { exams: [] } });
    testApi.listBlueprints.mockResolvedValue({ data: { blueprints: [] } });
    testApi.listTests.mockResolvedValue({ data: { tests: [] } });
    testApi.createBlueprint.mockResolvedValue({ data: { blueprint: { _id: "bp1" } } });
  });

  it("submits code, selectionRules.questionTypes, and marking instead of legacy allowedTypes/marks", async () => {
    render(<AdminExamsBlueprintsPage />);
    await waitFor(() => expect(testApi.listBlueprints).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: /New Blueprint/i }));
    fireEvent.change(screen.getByLabelText(/Blueprint Title/i), {
      target: { value: "JEE Main Mock 2026" },
    });

    const codeInput = screen.queryByLabelText(/Blueprint Code/i);
    if (codeInput) {
      fireEvent.change(codeInput, { target: { value: "JEE_MOCK_2026" } });
    }

    fireEvent.click(screen.getByRole("button", { name: /Create Blueprint/i }));

    await waitFor(() => expect(testApi.createBlueprint).toHaveBeenCalledTimes(1));
    const payload = testApi.createBlueprint.mock.calls[0][0];

    expect(typeof payload.code).toBe("string");
    expect(payload.code).toMatch(/^[A-Z0-9_-]{2,60}$/);
    expect(payload.sections[0].selectionRules?.questionTypes).toEqual(
      expect.arrayContaining(["SINGLE_CORRECT", "NUMERICAL"])
    );
    expect(payload.sections[0].marking).toEqual(
      expect.objectContaining({ positive: 4, negative: 1 })
    );
    expect(payload.sections[0].allowedTypes).toBeUndefined();
    expect(payload.sections[0].marks).toBeUndefined();
  });
});
