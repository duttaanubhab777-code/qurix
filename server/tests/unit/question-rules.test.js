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

describe("Bug #11: False duplicate fixes in question-rules", () => {
  it("does not normalize decimal options 2.5 and 3.5 to the same value", () => {
    const base = {
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: { text: "Find the value of x." },
    };
    const h1 = computeQuestionContentHash({
      ...base,
      options: [
        { key: "A", content: { text: "2.5" } },
        { key: "B", content: { text: "1.0" } },
      ],
    });
    const h2 = computeQuestionContentHash({
      ...base,
      options: [
        { key: "A", content: { text: "3.5" } },
        { key: "B", content: { text: "1.0" } },
      ],
    });
    expect(h1).not.toBe(h2);
  });

  it("preserves LaTeX grouping braces so x^{2+1} differs from x^2+1", () => {
    const h1 = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: { text: "Evaluate $x^{2+1}$" },
    });
    const h2 = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: { text: "Evaluate $x^2+1$" },
    });
    expect(h1).not.toBe(h2);
  });

  it("keeps single-digit tokens in computeTokenSimilarity", async () => {
    const { computeTokenSimilarity } = await import("../../src/utils/question-rules.js");
    const sim = computeTokenSimilarity(
      "A block of mass 2 kg moves with velocity 3 m/s",
      "A block of mass 5 kg moves with velocity 7 m/s"
    );
    expect(sim).toBeLessThan(1);
  });

  it("includes diagram/image fingerprints even when stem text is 12+ characters", () => {
    const h1 = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: {
        text: "Find the equivalent resistance of the circuit shown below.",
        assets: [{ publicId: "qurix/question-assets/circuit_1" }],
      },
    });
    const h2 = computeQuestionContentHash({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: {
        text: "Find the equivalent resistance of the circuit shown below.",
        assets: [{ publicId: "qurix/question-assets/circuit_2" }],
      },
    });
    expect(h1).not.toBe(h2);
  });
});
