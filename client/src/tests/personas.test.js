import { describe, it, expect } from "vitest";
import {
  derivePersona,
  deriveTermsForClasses,
  orderSubjectsForPersona,
  PERSONA_CONFIGS,
} from "../constants/personas.js";

describe("personas — pure derivation & ordering helpers", () => {
  it("derives JEE and WBJEE personas for engineering exams", () => {
    expect(derivePersona([{ code: "JEE_MAIN", category: "ENGINEERING" }])).toBe("JEE");
    expect(derivePersona([{ code: "WBJEE", category: "ENGINEERING" }])).toBe("WBJEE");
  });

  it("derives NEET for NEET UG", () => {
    expect(derivePersona([{ code: "NEET_UG", category: "MEDICAL" }])).toBe("NEET");
  });

  it("derives BOARD for WBCHSE/CBSE board exams", () => {
    expect(derivePersona([{ code: "WBCHSE_11", category: "BOARD" }])).toBe("BOARD");
    expect(derivePersona([{ code: "CBSE_12", category: "BOARD" }])).toBe("BOARD");
  });

  it("derives FUN for Fun Quiz and MIXED when combining multiple exam families", () => {
    expect(derivePersona([{ code: "FUN_QUIZ" }])).toBe("FUN");
    expect(
      derivePersona([
        { code: "JEE_MAIN", category: "ENGINEERING" },
        { code: "WBCHSE_12", category: "BOARD" },
      ])
    ).toBe("MIXED");
  });

  it("derives WBCHSE semester terms cleanly from classLevels", () => {
    expect(deriveTermsForClasses(["11"])).toEqual(["SEM_1", "SEM_2"]);
    expect(deriveTermsForClasses(["12"])).toEqual(["SEM_3", "SEM_4"]);
    expect(deriveTermsForClasses(["11", "12"])).toEqual(["SEM_1", "SEM_2", "SEM_3", "SEM_4"]);
  });

  it("orders subjects with Biology first for NEET and Physics first for JEE", () => {
    const subjects = [
      { _id: "1", name: "Chemistry", code: "CHEM" },
      { _id: "2", name: "Mathematics", code: "MATH" },
      { _id: "3", name: "Biology", code: "BIO" },
      { _id: "4", name: "Physics", code: "PHY" },
    ];
    const med = orderSubjectsForPersona(subjects, "NEET").map((s) => s.code);
    expect(med[0]).toBe("BIO");

    const eng = orderSubjectsForPersona(subjects, "JEE").map((s) => s.code);
    expect(eng[0]).toBe("PHY");
    expect(eng[1]).toBe("CHEM");
    expect(eng[2]).toBe("MATH");

    expect(PERSONA_CONFIGS.FUN.dataAttr).toBe("fun");
  });
});
