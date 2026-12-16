import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Question } from "../../src/models/question.model.js";
import { updateQuestionSchema } from "../../src/validators/question.validator.js";
import { updateQuestion } from "../../src/services/question.service.js";

describe("Round 2 Item 4 — PATCH clears textAnswer and nullable fields in DB", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("validates and clears answer.textAnswer, solution.hint, solution.content.text, and source on PATCH", async () => {
    const admin = await User.create({
      fullName: "Admin",
      username: "admin_item4",
      email: "admin_item4@example.com",
      passwordHash: "hash",
      role: "ADMIN",
      isEmailVerified: true,
    });
    const subject = await Subject.create({ name: "Physics", slug: "physics-4", code: "PHY4" });
    const chapter = await Chapter.create({ subjectId: subject._id, title: "Mechanics", slug: "mechanics-4" });

    const created = await Question.create({
      domain: "ACADEMIC",
      academic: { classLevels: ["11"], examIds: [] },
      subjectId: subject._id,
      chapterId: chapter._id,
      type: "SHORT_ANSWER",
      difficulty: "MEDIUM",
      language: "EN",
      status: "APPROVED",
      content: { text: "State Newton's 2nd law.", assets: [] },
      options: [],
      answer: { correctOptions: [], textAnswer: "F = ma" },
      solution: { hint: "Use momentum", content: { text: "Rate of change of momentum", assets: [] } },
      source: { isPyq: true, examCode: "JEEM", year: 2022, shift: "Shift 1", reference: "Q1" },
      marks: { positive: 4, negative: 0, partial: 0 },
      createdBy: admin._id,
    });

    const patchBody = {
      answer: { correctOptions: [], textAnswer: null },
      solution: { hint: "", content: { text: "Full derivation F = dp/dt = ma", assets: [] } },
      source: { isPyq: false, examCode: null, year: null, shift: null, reference: "" },
    };
    const parsed = updateQuestionSchema.parse({ params: { id: created._id.toString() }, body: patchBody });
    const updated = await updateQuestion(
      created._id.toString(),
      parsed.body,
      { actorId: admin._id.toString() },
      { id: admin._id.toString(), role: "ADMIN" }
    );

    expect(updated.answer.textAnswer).toBeNull();
    expect(updated.solution.hint).toBe("");
    expect(updated.solution.content.text).toBe("Full derivation F = dp/dt = ma");
    expect(updated.source.isPyq).toBe(false);
    expect(updated.source.examCode).toBeNull();
  });
});
