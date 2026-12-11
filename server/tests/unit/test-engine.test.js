import { describe, it, expect } from "vitest";
import { allocateDifficultyCounts } from "../../src/utils/random-selection.js";
import { evaluateTestAttempt } from "../../src/utils/calculate-score.js";
import { SCORING_STRATEGIES } from "../../src/constants/question.constants.js";

describe("Qurix Intelligent Test Engine", () => {
  it("computes exact 40/40/20 difficulty split with Largest Remainder tie-breaking", () => {
    const q10 = allocateDifficultyCounts(10);
    expect(q10).toEqual({ HARD: 4, MEDIUM: 4, EASY: 2 });

    const q5 = allocateDifficultyCounts(5);
    expect(q5).toEqual({ HARD: 2, MEDIUM: 2, EASY: 1 });

    const q1 = allocateDifficultyCounts(1);
    expect(q1.HARD + q1.MEDIUM + q1.EASY).toBe(1);
    expect(q1.HARD).toBe(1);
  });

  it("evaluates SINGLE_CORRECT, NUMERICAL, and leaves SHORT_ANSWER as PENDING_MANUAL", () => {
    const testDoc = {
      totalMarks: 13,
      questionSnapshots: [
        {
          questionId: "q1",
          sectionKey: "PHY",
          type: "SINGLE_CORRECT",
          marksSnapshot: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          answerSnapshot: { correctOptions: ["A"] },
        },
        {
          questionId: "q2",
          sectionKey: "PHY",
          type: "NUMERICAL",
          marksSnapshot: {
            positive: 4,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.NUMERICAL_TOLERANCE,
          },
          answerSnapshot: { numericValue: 13.6, tolerance: 0.1 },
        },
        {
          questionId: "q3",
          sectionKey: "BOARD",
          type: "SHORT_ANSWER",
          marksSnapshot: {
            positive: 5,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.MANUAL,
          },
          answerSnapshot: {},
        },
      ],
    };

    const attemptDoc = {
      responses: [
        { questionId: "q1", selectedOptions: ["A"], timeSpentSec: 30 },
        { questionId: "q2", numericalAnswer: 13.55, timeSpentSec: 45 },
        { questionId: "q3", textAnswer: "Detailed board derivation...", timeSpentSec: 120 },
      ],
    };

    const evaluated = evaluateTestAttempt({ testDoc, attemptDoc });
    expect(evaluated.correctCount).toBe(2);
    expect(evaluated.pendingManualCount).toBe(1);
    expect(evaluated.obtainedMarks).toBe(8);
    expect(evaluated.totalMarks).toBe(13);
  });
});
