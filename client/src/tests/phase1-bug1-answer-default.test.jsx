import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  normalizeCorrectOptions,
  candidateToFormPatch,
  validateQuestionForm,
} from "../pages/Admin/questionForm.js";
import BulkImportTab from "../pages/Admin/BulkImportTab.jsx";

describe("Phase 1 Bug #1 — Never auto-select option A as default correct answer", () => {
  it("normalizeCorrectOptions keeps empty selection for all choice types", () => {
    expect(normalizeCorrectOptions("SINGLE_CORRECT", [])).toEqual([]);
    expect(normalizeCorrectOptions("MULTIPLE_CORRECT", [])).toEqual([]);
    expect(normalizeCorrectOptions("ASSERTION_REASON", [])).toEqual([]);
    expect(normalizeCorrectOptions("MATRIX_MATCH", [])).toEqual([]);
    expect(normalizeCorrectOptions("TRUE_FALSE", [])).toEqual([]);
  });

  it("candidateToFormPatch leaves correctOptions empty when parsed candidate has no answer and fails validation", () => {
    const cand = {
      index: 1,
      type: "SINGLE_CORRECT",
      stem: "What is the SI unit of force?",
      options: [
        { key: "A", text: "Joule" },
        { key: "B", text: "Newton" },
        { key: "C", text: "Watt" },
        { key: "D", text: "Pascal" },
      ],
      correctOptions: [],
    };

    const patch = candidateToFormPatch(cand);
    expect(patch.correctOptions).toEqual([]);

    const { errors } = validateQuestionForm({
      domain: "ACADEMIC",
      subjectId: "sub1",
      chapterId: "ch1",
      positiveMarks: 4,
      negativeMarks: 1,
      partialMarks: 0,
      estimatedTimeSec: 60,
      ...patch,
    });
    expect(errors).toContain("Mark exactly 1 correct option.");
  });

  it("BulkImportTab shows 'Answer needed' badge when a candidate has no correct answer", () => {
    const cand = {
      index: 1,
      number: 1,
      type: "SINGLE_CORRECT",
      language: "EN",
      confidence: 0.9,
      stem: "What is 2 + 2?",
      options: [
        { key: "A", text: "3" },
        { key: "B", text: "4" },
      ],
      correctOptions: [],
    };
    const patch = candidateToFormPatch(cand);
    const { errors } = validateQuestionForm({
      domain: "ACADEMIC",
      subjectId: "sub1",
      chapterId: "ch1",
      positiveMarks: 4,
      negativeMarks: 1,
      partialMarks: 0,
      estimatedTimeSec: 60,
      ...patch,
    });

    render(
      <BulkImportTab
        ocrLang="eng"
        setOcrLang={() => {}}
        ocrLoading={false}
        onPickFile={() => {}}
        ocrResult={{ fileName: "test.pdf", candidateCount: 1, candidates: [cand] }}
        selectedCands={new Set([1])}
        savedCands={new Set()}
        candidateChecks={{ 1: errors }}
        onToggle={() => {}}
        onSelectAll={() => {}}
        onSelectNone={() => {}}
        onLoadInStudio={() => {}}
        onUpdateCandidate={() => {}}
        onRemoveCandidate={() => {}}
        onSaveSelected={() => {}}
        bulkSaving={false}
        bulk={{ done: 0, total: 0, saved: 0, failed: 0 }}
        syllabusBanner={null}
      />
    );

    expect(screen.getByText(/Answer needed/i)).toBeTruthy();
  });
});
