import { describe, it, expect } from "vitest";
import { parseCandidateQuestionsFromText } from "../../src/utils/question-parser.js";

describe("Phase 2 — OCR / Paste Parser Golden Corpus & Field Confidence (B7)", () => {
  it("parses English MCQ with explicit Answer and Solution with high confidence", () => {
    const raw = `
Q1. What is the SI unit of electric charge?
(A) Ampere
(B) Coulomb
(C) Volt
(D) Ohm
Answer: B
Solution: Electric charge is measured in Coulombs (C).
`;
    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    const q = parsed[0];
    expect(q.type).toBe("SINGLE_CORRECT");
    expect(q.options).toHaveLength(4);
    expect(q.correctOptions).toEqual(["B"]);
    expect(q.solutionText).toContain("Coulombs");
    expect(q.fieldConfidence).toBeDefined();
    expect(q.fieldConfidence.stem).toBeGreaterThanOrEqual(0.7);
    expect(q.fieldConfidence.options).toBeGreaterThanOrEqual(0.7);
    expect(q.fieldConfidence.answer).toBeGreaterThanOrEqual(0.8);
    expect(q.needsAttention).not.toContain("answer");
  });

  it("parses Bengali MCQ with Bengali numerals and answer key", () => {
    const raw = `
১. আলোর বেগ শূন্যস্থানে কত?
(ক) 3 x 10^8 m/s
(খ) 3 x 10^6 m/s
(গ) 3 x 10^5 m/s
(ঘ) 3 x 10^7 m/s
উত্তর: ক
`;
    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    const q = parsed[0];
    expect(q.stem).toContain("আলোর বেগ");
    expect(q.options).toHaveLength(4);
    expect(q.correctOptions).toEqual(["A"]);
    expect(q.fieldConfidence.answer).toBeGreaterThanOrEqual(0.8);
  });

  it("parses same-line options (A) ... (B) ... (C) ... (D) ...", () => {
    const raw = `
2. If f(x) = x^2, then f'(3) equals:
(A) 3   (B) 6   (C) 9   (D) 12
Ans: (B)
`;
    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].options.map((o) => o.key)).toEqual(["A", "B", "C", "D"]);
    expect(parsed[0].correctOptions).toEqual(["B"]);
  });

  it("never auto-fills uncertain answer key and flags needsAttention: ['answer']", () => {
    const raw = `
3. Which gas is most abundant in Earth's atmosphere?
(A) Oxygen
(B) Nitrogen
(C) Argon
(D) Carbon dioxide
`;
    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    const q = parsed[0];
    expect(q.correctOptions).toEqual([]);
    expect(q.fieldConfidence.answer).toBeLessThan(0.5);
    expect(q.needsAttention).toContain("answer");
  });

  it("parses Multiple-Correct, Numerical, Assertion-Reason, and Short Answer in a mixed batch", () => {
    const raw = `
Q1. Which of the following are prime numbers?
(A) 2
(B) 3
(C) 4
(D) 5
Answer: A, B, D

Q2. Find the value of 12.5 + 7.5.
Answer: 20

Q3. Assertion (A): Metals are good conductors of electricity.
Reason (R): Metals have free electrons.
(A) Both A and R are true and R is the correct explanation of A
(B) Both A and R are true but R is not the correct explanation of A
(C) A is true but R is false
(D) A is false but R is true
Ans: A

Q4. Define Lenz's law and explain its relation to conservation of energy.
`;
    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(4);

    // Multi-correct
    expect(parsed[0].type).toBe("MULTIPLE_CORRECT");
    expect(parsed[0].correctOptions).toEqual(["A", "B", "D"]);

    // Numerical / Integer
    expect(["NUMERICAL", "INTEGER"]).toContain(parsed[1].type);
    expect(parsed[1].numericValue).toBe(20);

    // Assertion-Reason
    expect(["ASSERTION_REASON", "SINGLE_CORRECT"]).toContain(parsed[2].type);
    expect(parsed[2].correctOptions).toEqual(["A"]);

    // Short / Long subjective
    expect(["SHORT_ANSWER", "LONG_ANSWER"]).toContain(parsed[3].type);
  });
});
