import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { convertNaturalMathToLatex } from "../utils/mathAutoConvert.js";
import {
  candidateToFormPatch,
  buildQuestionPayload,
} from "../pages/Admin/questionForm.js";
import BulkImportTab from "../pages/Admin/BulkImportTab.jsx";

describe("Bulk Import PYQ extraction, Auto-LaTeX & inline PYQ editing", () => {
  it("auto-converts physics dimensional formulas and spaced SI exponents to LaTeX", () => {
    expect(convertNaturalMathToLatex("Dimension is M L -1 T -2")).toContain("$M L^{-1} T^{-2}$");
    expect(convertNaturalMathToLatex("Unit is N sm -2 and m s -2")).toContain("$N\\,s\\,m^{-2}$");
    expect(convertNaturalMathToLatex("Unit is N sm -2 and m s -2")).toContain("$m\\,s^{-2}$");
  });

  it("maps candidate.pyq onto Studio form fields and builds source.isPyq payload on draft save", () => {
    const cand = {
      index: 1,
      number: 5,
      type: "SINGLE_CORRECT",
      language: "EN",
      stem: "The pair of physical quantities not having same dimensions is :",
      options: [
        { key: "A", text: "Pressure and Young's modulus" },
        { key: "B", text: "Surface tension and impulse" },
        { key: "C", text: "Angular momentum and Planck's constant" },
        { key: "D", text: "Torque and energy" },
      ],
      correctOptions: ["B"],
      pyq: {
        isPyq: true,
        examCode: "JEE_MAIN",
        year: 2025,
        shift: "29 Jan Shift 1",
        reference: "JEE Main 2025, 29 Jan (Shift 1)",
      },
    };

    const patch = candidateToFormPatch(cand);
    expect(patch.isPyq).toBe(true);
    expect(patch.pyqExamCode).toBe("JEE_MAIN");
    expect(patch.pyqYear).toBe("2025");
    expect(patch.pyqShift).toBe("29 Jan Shift 1");
    expect(patch.pyqReference).toBe("JEE Main 2025, 29 Jan (Shift 1)");

    const fullForm = {
      domain: "ACADEMIC",
      subjectId: "507f1f77bcf86cd799439011",
      chapterId: "507f1f77bcf86cd799439012",
      difficulty: "MEDIUM",
      language: "EN",
      positiveMarks: 4,
      negativeMarks: 1,
      partialMarks: 0,
      scoringStrategy: "EXACT_MATCH",
      autoLatex: true,
      ...patch,
    };
    const payload = buildQuestionPayload(fullForm, { status: "DRAFT" });
    expect(payload.source).toEqual({
      isPyq: true,
      examCode: "JEE_MAIN",
      year: 2025,
      shift: "29 Jan Shift 1",
      reference: "JEE Main 2025, 29 Jan (Shift 1)",
    });
  });

  it("displays the PYQ badge on BulkImportTab candidate cards and allows inline Auto-LaTeX & PYQ editing", () => {
    const onUpdateCandidate = vi.fn();
    const cand = {
      index: 1,
      number: 5,
      type: "SINGLE_CORRECT",
      language: "EN",
      confidence: 0.9,
      stem: "Dimension of stress is M L -1 T -2",
      options: [
        { key: "A", text: "M L -1 T -2" },
        { key: "B", text: "M L 2 T -2" },
      ],
      correctOptions: ["A"],
      warnings: [],
      pyq: {
        isPyq: true,
        examCode: "JEE_MAIN",
        year: 2025,
        shift: "29 Jan Shift 1",
        reference: "JEE Main 2025, 29 Jan (Shift 1)",
      },
    };

    render(
      <BulkImportTab
        domain="ACADEMIC"
        ocrLang="eng"
        setOcrLang={vi.fn()}
        ocrLoading={false}
        ocrResult={{
          fileName: "jee-2025.pdf",
          candidates: [cand],
          warnings: [],
        }}
        handleOcrFileChange={vi.fn()}
        selectedCands={new Set([1])}
        setSelectedCands={vi.fn()}
        savedCands={new Set()}
        candidateChecks={new Map([[1, []]])}
        loadCandidateIntoStudio={vi.fn()}
        saveSelectedCandidates={vi.fn()}
        onUpdateCandidate={onUpdateCandidate}
        bulk={{ running: false, done: 0, total: 0 }}
      />
    );

    // PYQ badge visible on card
    expect(screen.getByText(/PYQ.*JEE Main 2025/i)).toBeTruthy();

    // Open inline editor and trigger Auto-LaTeX + Save Changes
    fireEvent.click(screen.getByRole("button", { name: /Edit Here/i }));
    fireEvent.click(screen.getByRole("button", { name: /Auto-LaTeX/i }));
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    expect(onUpdateCandidate).toHaveBeenCalledTimes(1);
    const updated = onUpdateCandidate.mock.calls[0][1];
    expect(updated.stem).toContain("$M L^{-1} T^{-2}$");
    expect(updated.pyq).toMatchObject({ isPyq: true, examCode: "JEE_MAIN", year: 2025 });
  });

  it("auto-converts bracketed, variable-exponent, and reordered dimensional formulas plus Greek symbols", () => {
    expect(convertNaturalMathToLatex("[ M 0 L 2 T -2 ]")).toBe("$[M^{0} L^{2} T^{-2}]$");
    expect(convertNaturalMathToLatex("[ M a L b T c ]")).toBe("$[M^{a} L^{b} T^{c}]$");
    expect(convertNaturalMathToLatex("L -2 M 1 T 0")).toBe("$L^{-2} M^{1} T^{0}$");
    expect(convertNaturalMathToLatex("ϵ")).toContain("\\epsilon");
    expect(convertNaturalMathToLatex("[ML –2 T –2 ]")).toBe("$[M L^{-2} T^{-2}]$");
  });

  it("renders Matrix Match Markdown pipe tables as responsive HTML tables with KaTeX in BulkImportTab", () => {
    const stem = [
      "Match List - I with List - II.",
      "",
      "| List - I | List - II |",
      "| --- | --- |",
      "| (A) Young's Modulus | (I) $M L^{-1} T^{-1}$ |",
      "| (B) Torque | (II) $M L^{-1} T^{-2}$ |",
      "| (C) Coefficient of Viscosity | (III) $M^{-1} L^{3} T^{-2}$ |",
      "| (D) Gravitational Constant | (IV) $M L^{2} T^{-2}$ |",
    ].join("\n");

    const { container } = render(
      <BulkImportTab
        domain="ACADEMIC"
        ocrLang="eng"
        setOcrLang={vi.fn()}
        ocrLoading={false}
        ocrResult={{
          fileName: "matrix.pdf",
          candidates: [
            {
              index: 1,
              number: 7,
              type: "MATRIX_MATCH",
              language: "EN",
              confidence: 0.9,
              stem,
              options: [
                { key: "A", text: "(A)-(II), (B)-(IV), (C)-(I), (D)-(III)" },
                { key: "B", text: "(A)-(II), (B)-(I), (C)-(IV), (D)-(III)" },
              ],
              correctOptions: ["A"],
              warnings: [],
              pyq: { isPyq: false },
            },
          ],
          warnings: [],
        }}
        handleOcrFileChange={vi.fn()}
        selectedCands={new Set([1])}
        setSelectedCands={vi.fn()}
        savedCands={new Set()}
        candidateChecks={new Map([[1, []]])}
        loadCandidateIntoStudio={vi.fn()}
        saveSelectedCandidates={vi.fn()}
        onUpdateCandidate={vi.fn()}
        bulk={{ running: false, done: 0, total: 0 }}
      />
    );

    const table = container.querySelector("table");
    expect(table).toBeTruthy();
    expect(table.classList.contains("qx-math-table")).toBe(true);
    expect(table.textContent).toContain("List - I");
    expect(table.textContent).toContain("Young's Modulus");
    expect(container.querySelector(".katex")).toBeTruthy();
  });
});
