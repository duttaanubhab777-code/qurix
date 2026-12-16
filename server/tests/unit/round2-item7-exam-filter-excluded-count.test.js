import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Exam } from "../../src/models/exam.model.js";
import { Question } from "../../src/models/question.model.js";
import { Blueprint } from "../../src/models/blueprint.model.js";
import { updateBlueprintStatus } from "../../src/services/blueprint.service.js";
import { generateAutoTest } from "../../src/services/test.service.js";
import { countUntaggedExamQuestionsBySubject } from "../../scripts/count-untagged-exam-questions.js";

describe("Round 2 Item 7 — Exam filter excluded count & read-only audit script", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("reports how many untagged questions were excluded in blueprint publish and test generation errors, and counts them per subject", async () => {
    const admin = await User.create({
      fullName: "Admin 7",
      username: "admin_item7",
      email: "admin_item7@example.com",
      passwordHash: "hash",
      role: "ADMIN",
      isEmailVerified: true,
    });
    const subject = await Subject.create({ name: "Physics", slug: "physics-7", code: "PHY7" });
    const chapter = await Chapter.create({ subjectId: subject._id, title: "Optics", slug: "optics-7" });
    const exam = await Exam.create({ name: "JEE Main", slug: "jee-main-7", code: "JEEM", category: "COMPETITIVE" });

    // 1 tagged question
    await Question.create({
      domain: "ACADEMIC",
      subjectId: subject._id,
      chapterId: chapter._id,
      academic: { classLevels: ["12"], examIds: [exam._id] },
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      language: "EN",
      status: "APPROVED",
      content: { text: "Tagged optics Q", assets: [] },
      options: [
        { key: "A", content: { text: "1", assets: [] } },
        { key: "B", content: { text: "2", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      marks: { positive: 4, negative: 1, partial: 0 },
      createdBy: admin._id,
    });

    // 3 untagged questions (no academic.examIds and no source.examCode)
    for (let i = 0; i < 3; i += 1) {
      await Question.create({
        domain: "ACADEMIC",
        subjectId: subject._id,
        chapterId: chapter._id,
        academic: { classLevels: ["12"], examIds: [] },
        source: { isPyq: false, examCode: null },
        type: "SINGLE_CORRECT",
        difficulty: "MEDIUM",
        language: "EN",
        status: "APPROVED",
        content: { text: `Untagged optics Q ${i}`, assets: [] },
        options: [
          { key: "A", content: { text: "1", assets: [] } },
          { key: "B", content: { text: "2", assets: [] } },
        ],
        answer: { correctOptions: ["A"] },
        marks: { positive: 4, negative: 1, partial: 0 },
        createdBy: admin._id,
      });
    }

    const audit = await countUntaggedExamQuestionsBySubject();
    expect(audit.totalUntagged).toBe(3);
    expect(audit.bySubject).toEqual([
      expect.objectContaining({
        subjectName: "Physics",
        untaggedCount: 3,
        totalApproved: 4,
      }),
    ]);

    const bp = await Blueprint.create({
      title: "Optics Exam Mock",
      code: "BP_OPTICS_7",
      domain: "ACADEMIC",
      examId: exam._id,
      durationSeconds: 1800,
      totalMarks: 16,
      status: "DRAFT",
      createdBy: admin._id,
      sections: [
        {
          key: "SEC_A",
          title: "Physics",
          questionCount: 4,
          marking: { positive: 4, negative: 1, partial: 0 },
          selectionRules: {
            questionTypes: ["SINGLE_CORRECT"],
            subjectIds: [subject._id],
            chapterIds: [chapter._id],
          },
        },
      ],
    });

    await expect(
      updateBlueprintStatus(bp._id.toString(), "PUBLISHED", { actorId: admin._id.toString() })
    ).rejects.toThrow(/3 matching question\(s\) excluded because they have no exam tag/i);

    // Force-publish to test runtime generation error message as well
    await Blueprint.updateOne({ _id: bp._id }, { $set: { status: "PUBLISHED" } });

    await expect(
      generateAutoTest(
        { blueprintId: bp._id.toString() },
        { id: admin._id.toString(), role: "ADMIN" }
      )
    ).rejects.toThrow(/3 matching question\(s\) excluded because they have no exam tag/i);
  });
});
