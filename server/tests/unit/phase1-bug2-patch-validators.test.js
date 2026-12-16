import { describe, it, expect } from "vitest";
import { updateQuestionSchema } from "../../src/validators/question.validator.js";
import { updateBlueprintSchema } from "../../src/validators/blueprint.validator.js";
import { updatePassageSchema } from "../../src/validators/passage.validator.js";

const VALID_ID = "507f1f77bcf86cd799439011";

describe("Phase 1 Bug #2 — PATCH update schemas must not turn missing keys into null", () => {
  it("updateQuestionSchema keeps omitted nullable fields undefined and clears only explicit null or empty string", () => {
    const parsed = updateQuestionSchema.parse({
      params: { id: VALID_ID },
      body: {
        difficulty: "HARD",
        answer: { numericValue: 42 },
        academic: { classLevels: ["12"] },
        source: { isPyq: true },
      },
    });

    expect(parsed.body).not.toHaveProperty("passageId");
    expect(parsed.body).not.toHaveProperty("translationGroupId");
    expect(parsed.body).not.toHaveProperty("passageOrder");
    expect(parsed.body.answer).not.toHaveProperty("unit");
    expect(parsed.body.answer).not.toHaveProperty("textAnswer");
    expect(parsed.body.academic).not.toHaveProperty("term");
    expect(parsed.body.source).not.toHaveProperty("shift");
    expect(parsed.body.source).not.toHaveProperty("year");

    const cleared = updateQuestionSchema.parse({
      params: { id: VALID_ID },
      body: {
        passageId: "",
        translationGroupId: null,
        passageOrder: "",
        academic: { term: "" },
        source: { shift: null, year: "" },
      },
    });

    expect(cleared.body.passageId).toBeNull();
    expect(cleared.body.translationGroupId).toBeNull();
    expect(cleared.body.passageOrder).toBeNull();
    expect(cleared.body.academic.term).toBeNull();
    expect(cleared.body.source.shift).toBeNull();
    expect(cleared.body.source.year).toBeNull();
  });

  it("updateBlueprintSchema keeps omitted term undefined and clears explicit null or empty string", () => {
    const parsed = updateBlueprintSchema.parse({
      params: { id: VALID_ID },
      body: { title: "JEE Main Mock 2026" },
    });

    expect(parsed.body).not.toHaveProperty("term");

    const cleared = updateBlueprintSchema.parse({
      params: { id: VALID_ID },
      body: { term: "" },
    });
    expect(cleared.body.term).toBeNull();
  });

  it("updatePassageSchema keeps omitted translationGroupId, subjectId, chapterId undefined", () => {
    const parsed = updatePassageSchema.parse({
      params: { id: VALID_ID },
      body: { title: "Updated Passage Title" },
    });

    expect(parsed.body).not.toHaveProperty("translationGroupId");
    expect(parsed.body).not.toHaveProperty("subjectId");
    expect(parsed.body).not.toHaveProperty("chapterId");

    const cleared = updatePassageSchema.parse({
      params: { id: VALID_ID },
      body: { translationGroupId: "", subjectId: null, chapterId: "" },
    });
    expect(cleared.body.translationGroupId).toBeNull();
    expect(cleared.body.subjectId).toBeNull();
    expect(cleared.body.chapterId).toBeNull();
  });

  it("rejects empty body on update schemas", () => {
    expect(() =>
      updateQuestionSchema.parse({ params: { id: VALID_ID }, body: {} })
    ).toThrow();
    expect(() =>
      updateBlueprintSchema.parse({ params: { id: VALID_ID }, body: {} })
    ).toThrow();
    expect(() =>
      updatePassageSchema.parse({ params: { id: VALID_ID }, body: {} })
    ).toThrow();
  });
});
