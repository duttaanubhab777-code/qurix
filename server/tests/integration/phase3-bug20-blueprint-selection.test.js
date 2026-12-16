import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Exam } from "../../src/models/exam.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { Blueprint } from "../../src/models/blueprint.model.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { generateAutoTest } from "../../src/services/test.service.js";
import { selectQuestionsForSection } from "../../src/utils/random-selection.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { FALLBACK_STRATEGIES } from "../../src/constants/pattern.constants.js";

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

const makeQuestion = async ({
  userId,
  subjectId,
  chapterId,
  text,
  language = "EN",
  translationGroupId = null,
  examIds = [],
  marksPositive = 4,
  isPyq = false,
  examCode = null,
  year = null,
  difficulty = "MEDIUM",
}) =>
  AcademicQuestion.create({
    domain: "ACADEMIC",
    type: "SINGLE_CORRECT",
    difficulty,
    language,
    translationGroupId,
    subjectId,
    chapterId,
    status: "APPROVED",
    content: { text, assets: [] },
    options: [
      { key: "A", content: { text: "Opt A" } },
      { key: "B", content: { text: "Opt B" } },
    ],
    answer: { correctOptions: ["A"] },
    marks: { positive: marksPositive, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
    academic: { examIds },
    source: { isPyq, examCode, year },
    createdBy: userId,
    contentHash: `hash_${Math.random().toString(36).slice(2)}_${Date.now()}`,
  });

const createBase = async () => {
  const user = await User.create({
    fullName: "Student One",
    username: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: `stu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@qurix.test`,
    passwordHash: "hash",
    role: ROLES.STUDENT,
    isEmailVerified: true,
    isActive: true,
  });
  const examA = await Exam.create({ name: "JEE Main", code: "JEE_MAIN", category: "COMPETITIVE" });
  const examB = await Exam.create({ name: "WBJEE", code: "WBJEE", category: "COMPETITIVE" });
  const subject = await Subject.create({ name: "Physics", slug: `phy-${Date.now()}`, code: `P${Date.now().toString().slice(-4)}` });
  const chapter = await Chapter.create({ subjectId: subject._id, title: "Kinematics", slug: `kin-${Date.now()}` });
  return { user, examA, examB, subject, chapter };
};

describe("Bug #20 — Blueprint selection rules (examId, marksFilter, pyqMix, mistakeRevisionRatio, fallback, translationGroupId)", () => {
  it("filters by blueprint.examId (academic.examIds or source.examCode) and marksFilter", async () => {
    const { user, examA, examB, subject, chapter } = await createBase();

    const qJee4 = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "JEE 4-mark question via examIds", examIds: [examA._id], marksPositive: 4,
    });
    const qJeeCode4 = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "JEE 4-mark question via source.examCode", isPyq: true, examCode: "JEE_MAIN", year: 2024, marksPositive: 4,
    });
    await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "JEE 2-mark question (should be excluded by marksFilter)", examIds: [examA._id], marksPositive: 2,
    });
    await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "WBJEE 4-mark question (wrong exam)", examIds: [examB._id], marksPositive: 4,
    });

    const bp = await Blueprint.create({
      domain: "ACADEMIC",
      examId: examA._id,
      title: "JEE 4-Mark Blueprint",
      code: "JEE_4M_BP",
      status: "PUBLISHED",
      createdBy: user._id,
      durationSeconds: 1800,
      totalMarks: 8,
      sections: [{
        key: "SEC_A",
        title: "Section A",
        order: 1,
        questionCount: 2,
        selectionRules: {
          questionTypes: ["SINGLE_CORRECT"],
          marksFilter: 4,
          difficultyMix: { easy: 0, medium: 100, hard: 0 },
        },
        marking: { positive: 4, negative: 1 },
      }],
    });

    const test = await generateAutoTest({ blueprintId: bp._id.toString(), language: "EN" }, { id: user._id.toString(), role: ROLES.STUDENT });
    const pickedIds = test.questionSnapshots.map((q) => q.questionId.toString()).sort();
    expect(pickedIds).toEqual([qJee4._id.toString(), qJeeCode4._id.toString()].sort());
  });

  it("applies pyqMix (pyqRatio, minYear, maxYear) when selecting questions", async () => {
    const { user, examA, subject, chapter } = await createBase();

    const pyq2023 = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "PYQ 2023", examIds: [examA._id], isPyq: true, year: 2023,
    });
    const pyq2024 = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "PYQ 2024", examIds: [examA._id], isPyq: true, year: 2024,
    });
    await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "Old PYQ 2015", examIds: [examA._id], isPyq: true, year: 2015,
    });
    const nonPyq1 = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "Fresh Q1", examIds: [examA._id], isPyq: false,
    });
    const nonPyq2 = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "Fresh Q2", examIds: [examA._id], isPyq: false,
    });

    const bp = await Blueprint.create({
      domain: "ACADEMIC",
      examId: examA._id,
      title: "PYQ 50% Blueprint",
      code: "PYQ_50_BP",
      status: "PUBLISHED",
      createdBy: user._id,
      durationSeconds: 1800,
      totalMarks: 16,
      sections: [{
        key: "SEC_A",
        title: "Section A",
        order: 1,
        questionCount: 4,
        selectionRules: {
          questionTypes: ["SINGLE_CORRECT"],
          difficultyMix: { easy: 0, medium: 100, hard: 0 },
          pyqMix: { pyqRatio: 50, minYear: 2020, maxYear: 2025 },
        },
        marking: { positive: 4, negative: 1 },
      }],
    });

    const test = await generateAutoTest({ blueprintId: bp._id.toString(), language: "EN" }, { id: user._id.toString(), role: ROLES.STUDENT });
    const pickedIds = test.questionSnapshots.map((q) => q.questionId.toString());
    expect(pickedIds).toHaveLength(4);
    const pyqPicked = test.questionSnapshots.filter((q) => q.sourceSnapshot?.isPyq);
    expect(pyqPicked).toHaveLength(2);
    expect(pyqPicked.every((q) => q.sourceSnapshot.year >= 2020 && q.sourceSnapshot.year <= 2025)).toBe(true);
    expect(pickedIds).toContain(pyq2023._id.toString());
    expect(pickedIds).toContain(pyq2024._id.toString());
    expect(pickedIds).toContain(nonPyq1._id.toString());
    expect(pickedIds).toContain(nonPyq2._id.toString());
  });

  it("falls back to recently attempted questions under default RELAX_DIFFICULTY instead of throwing", () => {
    const candidates = [
      { _id: "q1", difficulty: "MEDIUM", chapterId: "c1" },
      { _id: "q2", difficulty: "MEDIUM", chapterId: "c1" },
    ];
    const picked = selectQuestionsForSection({
      sectionKey: "SEC_A",
      candidates,
      questionCount: 2,
      difficultyMix: { easy: 0, medium: 100, hard: 0 },
      recentlyAttemptedIds: ["q1", "q2"],
      fallbackStrategy: FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
    });
    expect(picked).toHaveLength(2);
  });

  it("deduplicates translationGroupId when language is ALL so EN and BN versions never both appear", async () => {
    const { user, examA, subject, chapter } = await createBase();

    await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "Force equals mass times acceleration", language: "EN", translationGroupId: "grp-newton-2", examIds: [examA._id],
    });
    await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "বল সমান ভর গুণ ত্বরণ", language: "BN", translationGroupId: "grp-newton-2", examIds: [examA._id],
    });
    await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "Another distinct question", language: "EN", translationGroupId: null, examIds: [examA._id],
    });

    const bp = await Blueprint.create({
      domain: "ACADEMIC",
      examId: examA._id,
      title: "Bilingual Test",
      code: "BILINGUAL_BP",
      status: "PUBLISHED",
      createdBy: user._id,
      durationSeconds: 1800,
      totalMarks: 8,
      sections: [{
        key: "SEC_A",
        title: "Section A",
        order: 1,
        questionCount: 2,
        selectionRules: {
          questionTypes: ["SINGLE_CORRECT"],
          difficultyMix: { easy: 0, medium: 100, hard: 0 },
        },
        marking: { positive: 4, negative: 1 },
      }],
    });

    const test = await generateAutoTest({ blueprintId: bp._id.toString(), language: "ALL" }, { id: user._id.toString(), role: ROLES.STUDENT });
    expect(test.questionSnapshots).toHaveLength(2);
    const texts = test.questionSnapshots.map((q) => q.contentSnapshot.text);
    const hasEn = texts.includes("Force equals mass times acceleration");
    const hasBn = texts.includes("বল সমান ভর গুণ ত্বরণ");
    expect(hasEn && hasBn).toBe(false);
    expect(texts).toContain("Another distinct question");
  });

  it("applies mistakeRevisionRatio to include previously wrong questions", async () => {
    const { user, examA, subject, chapter } = await createBase();
    const wrongQ = await makeQuestion({
      userId: user._id, subjectId: subject._id, chapterId: chapter._id,
      text: "Previously wrong question", examIds: [examA._id],
    });
    const freshQs = [];
    for (let i = 0; i < 4; i++) {
      freshQs.push(
        await makeQuestion({
          userId: user._id, subjectId: subject._id, chapterId: chapter._id,
          text: `Fresh unseen question ${i}`, examIds: [examA._id],
        })
      );
    }

    // Create a past submitted attempt where user got wrongQ wrong (picked B instead of A)
    const pastTest = await Test.create({
      title: "Past Test",
      domain: "ACADEMIC",
      creationMode: "MANUAL",
      testKind: "CHAPTER_WISE",
      language: "EN",
      durationSeconds: 600,
      totalMarks: 4,
      sections: [{ key: "SEC_A", title: "A", order: 1 }],
      questionSnapshots: [{
        position: 1,
        sectionKey: "SEC_A",
        questionId: wrongQ._id,
        type: "SINGLE_CORRECT",
        difficulty: "MEDIUM",
        contentSnapshot: wrongQ.content,
        optionsSnapshot: wrongQ.options,
        marksSnapshot: wrongQ.marks,
        answerSnapshot: { correctOptions: ["A"] },
      }],
      createdBy: user._id,
    });
    await TestAttempt.create({
      testId: pastTest._id,
      userId: user._id,
      state: "SUBMITTED",
      startedAt: new Date(Date.now() - 60000),
      expiresAt: new Date(Date.now() + 60000),
      submittedAt: new Date(),
      responses: [{
        questionId: wrongQ._id,
        sectionKey: "SEC_A",
        selectedOptions: ["B"], // Wrong!
      }],
    });

    const bp = await Blueprint.create({
      domain: "ACADEMIC",
      examId: examA._id,
      title: "Mistake Revision BP",
      code: "MISTAKE_REV_BP",
      status: "PUBLISHED",
      createdBy: user._id,
      durationSeconds: 1800,
      totalMarks: 8,
      intelligencePolicy: {
        avoidRecentlyAttemptedDays: 30,
        mistakeRevisionRatio: 50,
        fallbackStrategy: "RELAX_DIFFICULTY",
      },
      sections: [{
        key: "SEC_A",
        title: "Section A",
        order: 1,
        questionCount: 2,
        selectionRules: {
          questionTypes: ["SINGLE_CORRECT"],
          difficultyMix: { easy: 0, medium: 100, hard: 0 },
        },
        marking: { positive: 4, negative: 1 },
      }],
    });

    const test = await generateAutoTest({ blueprintId: bp._id.toString(), language: "EN" }, { id: user._id.toString(), role: ROLES.STUDENT });
    const pickedIds = test.questionSnapshots.map((q) => q.questionId.toString());
    expect(pickedIds).toContain(wrongQ._id.toString());
  });
});
