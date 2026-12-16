import { describe, it, expect } from "vitest";
import { parseCandidateQuestionsFromText } from "../../src/utils/question-parser.js";

describe("Question Parser — PYQ extraction, Matrix Match options, inline Q-split, watermarks & physics LaTeX", () => {
  it("extracts and strips [JEE Main 2025, 29 Jan (Shift 1)] PYQ metadata from question stem", () => {
    const raw = [
      "Q5. The pair of physical quantities not having same dimensions is : [JEE Main 2025, 29 Jan (Shift 1)]",
      "(A) Pressure and Young's modulus",
      "(B) Surface tension and impulse",
      "(C) Angular momentum and Planck's constant",
      "(D) Torque and energy",
      "Ans: B",
    ].join("\n");

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    const q = parsed[0];
    expect(q.stem).toBe("The pair of physical quantities not having same dimensions is :");
    expect(q.stem).not.toContain("JEE Main 2025");
    expect(q.pyq).toEqual({
      isPyq: true,
      examCode: "JEE_MAIN",
      year: 2025,
      shift: "29 Jan Shift 1",
      reference: "JEE Main 2025, 29 Jan (Shift 1)",
    });
    expect(q.options).toHaveLength(4);
    expect(q.correctOptions).toEqual(["B"]);
  });

  it("correctly splits Matrix Match options and formats List-I / List-II into a Markdown pipe table", () => {
    const raw = [
      "Q4. Match List-I with List-II",
      "List-I List-II",
      "(A) Angular Impulse (I) M L -1 T -2",
      "(B) Latent Heat (II) M 0 L 2 T -2",
      "(C) Electrical resistivity (III) M L 2 T -1",
      "(D) Electromotive force (IV) M L 2 T -3 A -1",
      "[JEE Main 2025, 28 Jan (Shift 2)]",
      "(A) (A) - (III), (B) - (I), (C) - (II), (D) - (IV) (B) (A) - (II), (B) - (I), (C) - (IV), (D) - (III) (C) (A) - (III), (B) - (I), (C) - (IV), (D) - (II) (D) (A) - (I), (B) - (I), (C) - (IV), (D) - (II)",
    ].join("\n");

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    const q = parsed[0];
    expect(q.type).toBe("MATRIX_MATCH");
    expect(q.pyq).toMatchObject({
      isPyq: true,
      examCode: "JEE_MAIN",
      year: 2025,
      shift: "28 Jan Shift 2",
    });
    expect(q.options).toHaveLength(4);
    expect(q.options[0].key).toBe("A");
    expect(q.options[0].text).toBe("(A) - (III), (B) - (I), (C) - (II), (D) - (IV)");
    expect(q.options[1].key).toBe("B");
    expect(q.options[1].text).toBe("(A) - (II), (B) - (I), (C) - (IV), (D) - (III)");
    expect(q.options[2].key).toBe("C");
    expect(q.options[2].text).toBe("(A) - (III), (B) - (I), (C) - (IV), (D) - (II)");
    expect(q.options[3].key).toBe("D");
    expect(q.options[3].text).toBe("(A) - (I), (B) - (I), (C) - (IV), (D) - (II)");
    // Physics dimensional formulas converted to LaTeX & formatted as Markdown pipe table
    expect(q.stem).toContain("M L^{-1} T^{-2}");
    expect(q.stem).toContain("| List-I | List-II |");
    expect(q.stem).toContain("| (A) Angular Impulse | (I) $M L^{-1} T^{-2}$ |");
    expect(q.stem).toContain("| (D) Electromotive force | (IV) $M L^{2} T^{-3} A^{-1}$ |");
  });

  it("formats dotted Matrix Match (A. ... I. ...), normalizes en-dash/minus in dimensions, and cleans decimal spaces", () => {
    const raw = [
      "Q43 Match List-I with List-II",
      "List-I List-II",
      "A. Angular momentum I. [M L 2 T –2 ]",
      "B. Torque II. [ML –2 T –2 ]",
      "C. Stress III. [M L 2 T –1 ]",
      "D. Pressure gradient IV. [ML –1 T –2 ]",
      "Choose the correct answer from the options given below:",
      "(A) A – I, B – IV, C – III, D – II",
      "(B) A – III, B – I, C – IV, D – II",
      "(C) A – II, B – III, C – IV, D – I",
      "(D) A – IV, B – II, C – I, D – III",
    ].join("\n");

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    const q = parsed[0];
    expect(q.type).toBe("MATRIX_MATCH");
    expect(q.stem).toContain("| List-I | List-II |");
    expect(q.stem).toContain("| A. Angular momentum | I. $[M L^{2} T^{-2}]$ |");
    expect(q.stem).toContain("| B. Torque | II. $[M L^{-2} T^{-2}]$ |");
    expect(q.stem).toContain("| D. Pressure gradient | IV. $[M L^{-1} T^{-2}]$ |");
    expect(q.stem).toContain("Choose the correct answer from the options given below:");
  });

  it("fixes fractional exponents, SI unit negative exponents, decimal spacing, and Practice Sheet watermark remnants", () => {
    const raw = [
      "Q16. : Practice Sheet If mass is written as m = kc P G −1/2 h 1/2 with error (0. 60 ± 0. 003) g and β = 0. 3 s −1 :",
      "(A) 1/2",
      "(B) -1/2",
      "(C) 1",
      "(D) 2",
    ].join("\n");

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].stem).not.toContain("Practice Sheet");
    expect(parsed[0].stem).toContain("(0.60 ± 0.003)");
    expect(parsed[0].stem).toContain("$G^{-1/2}$");
    expect(parsed[0].stem).toContain("$h^{1/2}$");
    expect(parsed[0].stem).toContain("$s^{-1}$");
  });

  it("splits inline Q13/Q14/Q15 even when Q12 is missing, strips PW watermarks, and fixes broken ligatures", () => {
    const raw =
      "Q11 Match the LIST-I with LIST-II Choose the correct answer from the options given below : [JEE Main 2025, 3 Apr (Shift 1)] (A) A-IV, B-III, C-II, D-I (B) A-III, B-II, C-I, D-IV (C) A-II, B-IV, C-III, D-I (D) A-I, B-III, C-IV, D-II Master NCERT with PW Books APP JEE Q13 In an electromagnetic system, the quantity representing the ratio of electric fl ux and magnetic fl ux has dimension of , where value of 'Q' and 'R' are [JEE Main 2025, 4 Apr (Shift 1)] (A) (3, -5) (B) (-2, 2) (C) (-2, 1) (D) (1, -1) Q14 The dimension of is equal to that of : (Vacuum permeability and Vacuum permittivity) [JEE Main 2025, 7 Apr (Shift 2)] (A) Voltage (B) Capacitance (C) Inductance (D) Resistance";

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed.map((q) => q.number)).toEqual([11, 13, 14]);

    // Watermark stripped
    expect(parsed[0].stem).not.toContain("Master NCERT with PW Books APP");
    expect(parsed[0].options[3].text).not.toContain("Master NCERT");
    expect(parsed[0].pyq).toMatchObject({ isPyq: true, examCode: "JEE_MAIN", year: 2025 });

    // Q13 ligature fixed ("fl ux" -> "flux") + options split + PYQ extracted + missing formula warning
    expect(parsed[1].stem).toContain("electric flux and magnetic flux");
    expect(parsed[1].options.map((o) => o.text)).toEqual([
      "(3, -5)",
      "(-2, 2)",
      "(-2, 1)",
      "(1, -1)",
    ]);
    expect(parsed[1].pyq).toMatchObject({ isPyq: true, examCode: "JEE_MAIN", year: 2025, shift: "4 Apr Shift 1" });
    expect(parsed[1].warnings.some((w) => /missing.*formula|symbol/i.test(w))).toBe(true);

    // Q14 options split + PYQ extracted
    expect(parsed[2].options.map((o) => o.text)).toEqual([
      "Voltage",
      "Capacitance",
      "Inductance",
      "Resistance",
    ]);
    expect(parsed[2].pyq).toMatchObject({ isPyq: true, examCode: "JEE_MAIN", year: 2025, shift: "7 Apr Shift 2" });
  });

  it("does not wipe out single-line PDF pages that start with a coaching header like Physics Wallah", () => {
    const raw = `Physics Wallah JEE Main PYQ 1. Find the dimension of force. (A) M L T -2 (B) M L 2 T -2 (C) M L -1 T -2 (D) M T -2 2. Find the SI unit of pressure. (A) N m -2 (B) N m (C) J s (D) W`;
    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed.length).toBeGreaterThanOrEqual(1);
    expect(parsed[0].stem).toContain("dimension of force");
  });
});
