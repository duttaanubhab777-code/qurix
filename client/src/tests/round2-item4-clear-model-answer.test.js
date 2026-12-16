import { describe, it, expect } from "vitest";
import { buildQuestionPayload, createInitialOptions } from "../pages/Admin/questionForm.js";

const makeBaseForm = (overrides = {}) => ({
  domain: "ACADEMIC",
  subjectId: "507f1f77bcf86cd799439011",
  chapterId: "507f1f77bcf86cd799439012",
  classLevels: ["11"],
  examIds: ["507f1f77bcf86cd799439013"],
  term: null,
  isPyq: false,
  pyqExamCode: "",
  pyqYear: "",
  pyqShift: "",
  pyqReference: "",
  topicSlug: "",
  type: "SHORT_ANSWER",
  difficulty: "MEDIUM",
  nature: "",
  language: "EN",
  status: "APPROVED",
  tagsInput: "",
  estimatedTimeSec: 60,
  stemText: "Explain Newton's second law.",
  questionAssets: [],
  options: createInitialOptions(),
  correctOptions: [],
  numericValue: "",
  rangeMin: "",
  rangeMax: "",
  tolerance: "",
  unit: "",
  allowDecimal: false,
  decimalPlaces: 2,
  allowNegative: false,
  subjectiveAnswer: "",
  solutionHint: "",
  solutionText: "",
  solutionAssets: [],
  positiveMarks: 4,
  negativeMarks: 0,
  partialMarks: 0,
  scoringStrategy: "ALL_OR_NOTHING",
  ...overrides,
});

describe("Round 2 Item 4 — Clearing model answer and clearable fields", () => {
  it("sends textAnswer: null when subjectiveAnswer is cleared on SHORT_ANSWER / LONG_ANSWER", () => {
    const shortPayload = buildQuestionPayload(
      makeBaseForm({ type: "SHORT_ANSWER", subjectiveAnswer: "   " })
    );
    expect(shortPayload.answer).toHaveProperty("textAnswer", null);

    const longPayload = buildQuestionPayload(
      makeBaseForm({ type: "LONG_ANSWER", subjectiveAnswer: "" })
    );
    expect(longPayload.answer).toHaveProperty("textAnswer", null);
  });

  it("sends unit: null, empty solution fields, and nulled source fields when cleared", () => {
    const payload = buildQuestionPayload(
      makeBaseForm({
        type: "NUMERICAL",
        numericValue: "10",
        unit: "  ",
        solutionHint: "  ",
        solutionText: " ",
        isPyq: false,
      })
    );
    expect(payload.answer).toHaveProperty("unit", null);
    expect(payload.solution.hint).toBe("");
    expect(payload.solution.content.text).toBe("");
    expect(payload.source).toEqual({
      isPyq: false,
      examCode: null,
      year: null,
      shift: null,
      reference: "",
    });
  });
});
