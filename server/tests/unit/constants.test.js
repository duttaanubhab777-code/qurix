import { describe, it, expect } from "vitest";
import { ROLES, ROLE_VALUES, USER_STATUSES } from "../../src/constants/roles.constants.js";
import {
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  QUESTION_DOMAINS,
} from "../../src/constants/question.constants.js";
import { ATTEMPT_STATES } from "../../src/constants/status.constants.js";

describe("Platform Constants", () => {
  it("defines expected roles and statuses", () => {
    expect(ROLE_VALUES).toContain(ROLES.STUDENT);
    expect(ROLE_VALUES).toContain(ROLES.REVIEWER);
    expect(ROLE_VALUES).toContain(ROLES.ADMIN);
    expect(USER_STATUSES.ACTIVE).toBe("ACTIVE");
  });

  it("defines academic/non-academic domains, difficulties, and question types", () => {
    expect(QUESTION_DOMAINS.ACADEMIC).toBe("ACADEMIC");
    expect(QUESTION_DOMAINS.NON_ACADEMIC).toBe("NON_ACADEMIC");
    expect(DIFFICULTY_LEVELS.HARD).toBe("HARD");
    expect(QUESTION_TYPES.MULTIPLE_CORRECT).toBe("MULTIPLE_CORRECT");
    expect(QUESTION_TYPES.NUMERICAL).toBe("NUMERICAL");
    expect(ATTEMPT_STATES.IN_PROGRESS).toBe("IN_PROGRESS");
  });
});
