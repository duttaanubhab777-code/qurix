import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { startAttempt, saveResponse } from "../../src/services/attempt.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

const createSectionLimitTest = async ({ attemptLimit = null, sectionTimeLimitSec = null }) => {
  const user = await User.create({
    fullName: "Student Limit",
    username: `slim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: `slim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@qurix.test`,
    passwordHash: "hash",
    role: ROLES.STUDENT,
    isEmailVerified: true,
    isActive: true,
  });
  const subject = await Subject.create({ name: "Physics", slug: `phy-${Date.now()}`, code: `P${Date.now().toString().slice(-4)}` });
  const chapter = await Chapter.create({ subjectId: subject._id, title: "Optics", slug: `opt-${Date.now()}` });

  const questions = [];
  for (let i = 1; i <= 3; i++) {
    questions.push(
      await AcademicQuestion.create({
        domain: "ACADEMIC",
        type: "SINGLE_CORRECT",
        difficulty: "MEDIUM",
        language: "EN",
        subjectId: subject._id,
        chapterId: chapter._id,
        status: "APPROVED",
        content: { text: `Question ${i}`, assets: [] },
        options: [
          { key: "A", content: { text: "Opt A" } },
          { key: "B", content: { text: "Opt B" } },
        ],
        answer: { correctOptions: ["A"] },
        createdBy: user._id,
        contentHash: `h_${i}_${Date.now()}`,
      })
    );
  }

  const test = await Test.create({
    title: "Section Limit Test",
    domain: "ACADEMIC",
    creationMode: "MANUAL",
    testKind: "CHAPTER_WISE",
    language: "EN",
    durationSeconds: 3600,
    totalMarks: 8,
    sections: [
      {
        key: "SEC_B",
        title: "Section B",
        order: 1,
        attemptLimit,
        sectionTimeLimitSec,
      },
    ],
    questionSnapshots: questions.map((q, idx) => ({
      position: idx + 1,
      sectionKey: "SEC_B",
      questionId: q._id,
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      contentSnapshot: q.content,
      optionsSnapshot: q.options,
      marksSnapshot: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
      answerSnapshot: { correctOptions: ["A"] },
    })),
    isPublic: true,
    createdBy: user._id,
  });

  const { attempt } = await startAttempt({ testId: test._id.toString() }, user._id.toString());
  return { user, test, attempt, questions };
};

describe("Bug #22 — Server-side section attemptLimit & sectionTimeLimitSec enforcement", () => {
  it("blocks answering more than section.attemptLimit questions until another answer in that section is cleared", async () => {
    const { user, attempt, questions } = await createSectionLimitTest({ attemptLimit: 2 });
    const aId = attempt._id.toString();
    const uId = user._id.toString();

    await saveResponse(aId, uId, { questionId: questions[0]._id.toString(), selectedOptions: ["A"], seq: 1 });
    await saveResponse(aId, uId, { questionId: questions[1]._id.toString(), selectedOptions: ["A"], seq: 2 });

    // 3rd distinct answer in SEC_B should be rejected (attemptLimit = 2)
    await expect(
      saveResponse(aId, uId, { questionId: questions[2]._id.toString(), selectedOptions: ["B"], seq: 3 })
    ).rejects.toThrow(/at most 2/i);

    // Updating an already-answered question (Q1) is still allowed
    const upd = await saveResponse(aId, uId, { questionId: questions[0]._id.toString(), selectedOptions: ["B"], seq: 4 });
    expect(upd.saved).toBe(true);

    // Clearing Q1 frees a slot so Q3 can now be answered
    await saveResponse(aId, uId, { questionId: questions[0]._id.toString(), selectedOptions: [], seq: 5 });
    const q3 = await saveResponse(aId, uId, { questionId: questions[2]._id.toString(), selectedOptions: ["A"], seq: 6 });
    expect(q3.saved).toBe(true);
  });

  it("blocks saving responses to a section after its sectionTimeLimitSec has elapsed", async () => {
    const { user, attempt, questions } = await createSectionLimitTest({ sectionTimeLimitSec: 60 });
    const aId = attempt._id.toString();
    const uId = user._id.toString();

    // First save starts the section timer
    await saveResponse(aId, uId, { questionId: questions[0]._id.toString(), selectedOptions: ["A"], seq: 1 });

    // Backdate sectionStartedAt.SEC_B by 120 seconds (> 60s limit)
    await TestAttempt.updateOne(
      { _id: attempt._id },
      { $set: { "sectionStartedAt.SEC_B": new Date(Date.now() - 120 * 1000) } }
    );

    await expect(
      saveResponse(aId, uId, { questionId: questions[1]._id.toString(), selectedOptions: ["A"], seq: 2 })
    ).rejects.toThrow(/time limit.*SEC_B.*expired/i);
  });
});
