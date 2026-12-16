import { describe, it, expect } from "vitest";
import { parseCandidateQuestionsFromText } from "../../src/utils/question-parser.js";

describe("question-parser — Bug #8: SOLUTION_START_RE & ANSWER_LINE_RE require delimiters", () => {
  it("does not cut a question starting with 'Solve' or 'Solid'", () => {
    const raw = [
      "1. Solve for x in the equation 2x + 3 = 11.",
      "(A) 2",
      "(B) 4",
      "(C) 6",
      "(D) 8",
      "Ans: B",
      "Sol. 2x = 8 so x = 4.",
      "",
      "2. Solid sphere of mass M and radius R rolls without slipping.",
      "(A) 2/5 MR^2",
      "(B) 2/3 MR^2",
      "(C) 1/2 MR^2",
      "(D) MR^2",
      "Answer: A",
    ].join("\n");

    const candidates = parseCandidateQuestionsFromText(raw);
    expect(candidates).toHaveLength(2);
    expect(candidates[0].stem).toContain("Solve for x in the equation 2x + 3 = 11.");
    expect(candidates[0].options).toHaveLength(4);
    expect(candidates[0].correctOptions).toEqual(["B"]);
    expect(candidates[0].solutionText).toContain("2x = 8");

    expect(candidates[1].stem).toContain("Solid sphere of mass M and radius R");
    expect(candidates[1].options).toHaveLength(4);
    expect(candidates[1].correctOptions).toEqual(["A"]);
  });

  it("does not treat 'Answer the following' as an answer key line", () => {
    const raw = [
      "1. Consider the reaction below.",
      "Answer the following question based on standard conditions.",
      "(A) Endothermic",
      "(B) Exothermic",
      "(C) Isothermal",
      "(D) Adiabatic",
      "Ans: B",
    ].join("\n");

    const candidates = parseCandidateQuestionsFromText(raw);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].stem).toContain("Answer the following question");
    expect(candidates[0].correctOptions).toEqual(["B"]);
  });
});

describe("question-parser — Bug #9: numeric lines preserved, only clear page markers stripped", () => {
  it("preserves standalone numeric option lines like -5 and 42 while stripping clear page markers", () => {
    const raw = [
      "Page 1 of 4",
      "- 12 -",
      "1. What is the value of 5 - 10?",
      "(A)",
      "-5",
      "(B)",
      "5",
      "(C)",
      "42",
      "(D)",
      "0",
      "Ans: A",
    ].join("\n");

    const candidates = parseCandidateQuestionsFromText(raw);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].options.map((o) => o.text)).toEqual(["-5", "5", "42", "0"]);
    expect(candidates[0].stem).not.toContain("Page 1");
    expect(candidates[0].stem).not.toContain("- 12 -");
  });
});

describe("question-parser — Bug #10: numbering starting above 3 without mistaking numeric options", () => {
  it("splits a paper starting at Q31 into separate questions", () => {
    const raw = [
      "31. What is the SI unit of force?",
      "(A) Joule",
      "(B) Newton",
      "(C) Watt",
      "(D) Pascal",
      "Ans: B",
      "",
      "32. What is the SI unit of work?",
      "(A) Joule",
      "(B) Newton",
      "(C) Watt",
      "(D) Pascal",
      "Ans: A",
      "",
      "33. What is the SI unit of power?",
      "(A) Joule",
      "(B) Newton",
      "(C) Watt",
      "(D) Pascal",
      "Ans: C",
    ].join("\n");

    const candidates = parseCandidateQuestionsFromText(raw);
    expect(candidates).toHaveLength(3);
    expect(candidates.map((c) => c.number)).toEqual([31, 32, 33]);
    expect(candidates[0].correctOptions).toEqual(["B"]);
    expect(candidates[1].correctOptions).toEqual(["A"]);
    expect(candidates[2].correctOptions).toEqual(["C"]);
  });

  it("does not mistake numeric options 1) 2) 3) 4) for questions when numbering starts at 31", () => {
    const raw = [
      "31. Which planet is closest to the Sun?",
      "1) Mercury",
      "2) Venus",
      "3) Earth",
      "4) Mars",
      "Ans: 1",
      "",
      "32. Which planet is known as the Red Planet?",
      "1) Mercury",
      "2) Venus",
      "3) Earth",
      "4) Mars",
      "Ans: 4",
    ].join("\n");

    const candidates = parseCandidateQuestionsFromText(raw);
    expect(candidates).toHaveLength(2);
    expect(candidates.map((c) => c.number)).toEqual([31, 32]);
    expect(candidates[0].options).toHaveLength(4);
    expect(candidates[0].correctOptions).toEqual(["A"]);
    expect(candidates[1].options).toHaveLength(4);
    expect(candidates[1].correctOptions).toEqual(["D"]);
  });
});
