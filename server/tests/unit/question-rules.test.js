import { describe, it, expect } from "vitest";
import { computeQuestionContentHash } from "../../src/utils/question-rules.js";

describe("Question Rules & Duplicate Content Hash", () => {
  it("produces identical SHA-256 contentHash regardless of extra spaces or letter case", () => {
    const h1 = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: { text: "What is the   SI unit of Force?" },
      options: [
        { key: "A", content: { text: "Newton" } },
        { key: "B", content: { text: "Joule" } },
      ],
    });
    const h2 = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: { text: "what is the si unit of force?" },
      options: [
        { key: "A", content: { text: "newton" } },
        { key: "B", content: { text: "joule" } },
      ],
    });
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  it("produces different contentHash when language differs (EN vs BN)", () => {
    const en = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: { text: "Energy of electron" },
    });
    const bn = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "BN",
      content: { text: "Energy of electron" },
    });
    expect(en).not.toBe(bn);
  });
});
