import { describe, it, expect } from "vitest";
import { parseCandidateQuestionsFromText } from "../../src/services/upload.service.js";

describe("Bulk OCR Question Parser", () => {
  it("extracts numbered MCQ questions and options A-D from OCR text", () => {
    const sample = `
1. What is the SI unit of force?
(A) Joule
(B) Newton
(C) Watt
(D) Pascal

2. Derive the Bohr radius expression for Hydrogen atom.
    `;
    const candidates = parseCandidateQuestionsFromText(sample);
    expect(candidates.length).toBe(2);
    expect(candidates[0].type).toBe("SINGLE_CORRECT");
    expect(candidates[0].options.length).toBe(4);
    expect(candidates[1].type).toBe("SHORT_ANSWER");
  });
});
