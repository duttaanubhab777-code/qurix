import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Exam } from "../../src/models/exam.model.js";
import { User } from "../../src/models/user.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { EXAM_CATEGORIES } from "../../src/constants/exam.constants.js";
import { migrateOnboardingComplete } from "../../scripts/migrate-onboarding-complete.js";

describe("Phase B1 — Onboarding flow & migration", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("rejects onboarding completion when classLevels or targetExamIds are missing for STUDENT", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const res = await apiRequest()
      .patch("/api/v1/users/me")
      .set("Authorization", student.authHeader)
      .send({ onboarding: { complete: true } });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/class|target exam/i);
  });

  it("completes onboarding when classLevels, targetExamIds, and language are provided", async () => {
    const exam = await Exam.create({
      name: "JEE Main",
      code: "JEE_MAIN",
      category: EXAM_CATEGORIES.COMPETITIVE,
    });
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const res = await apiRequest()
      .patch("/api/v1/users/me")
      .set("Authorization", student.authHeader)
      .send({
        classLevels: ["12"],
        targetExamIds: [exam._id.toString()],
        preferences: { language: "BN" },
        onboarding: { complete: true },
      });

    expect(res.status).toBe(200);
    expect(res.body.data.user.onboarding.completedAt).toBeTruthy();
    expect(res.body.data.user.classLevels).toEqual(["12"]);
    expect(res.body.data.user.preferences.language).toBe("BN");
    expect(res.body.data.user.targetExamIds[0].code).toBe("JEE_MAIN");
    expect(res.body.data.user.targetExamIds[0].category).toBe("COMPETITIVE");
  });

  it("allows staff roles to complete onboarding without classLevels or targetExamIds", async () => {
    const teacher = await createAuthenticatedUser({ role: ROLES.TEACHER });

    const res = await apiRequest()
      .patch("/api/v1/users/me")
      .set("Authorization", teacher.authHeader)
      .send({ onboarding: { complete: true } });

    expect(res.status).toBe(200);
    expect(res.body.data.user.onboarding.completedAt).toBeTruthy();
  });

  it("migration script marks eligible existing students as completed and is idempotent", async () => {
    const exam = await Exam.create({
      name: "WBCHSE Class 12",
      code: "WBCHSE_12",
      category: EXAM_CATEGORIES.BOARD,
    });

    const eligible = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      extra: { classLevels: ["12"], targetExamIds: [exam._id] },
    });
    const incomplete = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      extra: { classLevels: [], targetExamIds: [] },
    });

    const run1 = await migrateOnboardingComplete();
    expect(run1.matched).toBe(1);
    expect(run1.updated).toBe(1);

    const run2 = await migrateOnboardingComplete();
    expect(run2.matched).toBe(0);
    expect(run2.updated).toBe(0);

    const refreshedEligible = await User.findById(eligible.user._id).lean();
    const refreshedIncomplete = await User.findById(incomplete.user._id).lean();
    expect(refreshedEligible.onboarding.completedAt).toBeTruthy();
    expect(refreshedIncomplete.onboarding.completedAt).toBeNull();
  });
});
