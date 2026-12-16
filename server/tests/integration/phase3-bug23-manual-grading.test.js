import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Notification } from "../../src/models/notification.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { Test } from "../../src/models/test.model.js";
import { Result } from "../../src/models/result.model.js";
import {
  startAttempt,
  saveResponse,
  submitAttempt,
  listPendingManualGrading,
  gradeManualResponses,
} from "../../src/services/attempt.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

const makeUser = (role, tag) =>
  User.create({
    fullName: `${role} ${tag}`,
    username: `${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: `${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@qurix.test`,
    passwordHash: "hash",
    role,
    isEmailVerified: true,
    isActive: true,
  });

const createSubjectiveAttemptFixture = async ({ creator, taker }) => {
  const subject = await Subject.create({ name: "Physics", slug: `phy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, code: `P${Math.floor(Math.random() * 9000 + 1000)}` });
  const chapter = await Chapter.create({ subjectId: subject._id, title: "Waves", slug: `wav-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` });

  const q = await AcademicQuestion.create({
    domain: "ACADEMIC",
    type: "SHORT_ANSWER",
    difficulty: "MEDIUM",
    language: "EN",
    subjectId: subject._id,
    chapterId: chapter._id,
    status: "APPROVED",
    content: { text: "Explain Doppler effect.", assets: [] },
    options: [],
    answer: { modelAnswerText: "Apparent frequency shift due to relative motion." },
    marks: { positive: 4, negative: 0, partial: 0, strategy: "EXACT_MATCH" },
    createdBy: creator._id,
    contentHash: `sub_${Date.now()}_${Math.random()}`,
  });

  const test = await Test.create({
    title: `Subjective Test by ${creator.fullName}`,
    domain: "ACADEMIC",
    creationMode: "MANUAL",
    testKind: "CHAPTER_WISE",
    language: "EN",
    durationSeconds: 1800,
    totalMarks: 4,
    sections: [{ key: "SEC_SUB", title: "Subjective", order: 1, evaluationMode: "MANUAL_REVIEW" }],
    questionSnapshots: [{
      position: 1,
      sectionKey: "SEC_SUB",
      questionId: q._id,
      type: "SHORT_ANSWER",
      difficulty: "MEDIUM",
      contentSnapshot: q.content,
      optionsSnapshot: [],
      marksSnapshot: { positive: 4, negative: 0, partial: 0, strategy: "EXACT_MATCH" },
      answerSnapshot: { modelAnswerText: "Apparent frequency shift." },
    }],
    isPublic: true,
    createdBy: creator._id,
  });

  const { attempt } = await startAttempt({ testId: test._id.toString() }, taker._id.toString());
  await saveResponse(attempt._id.toString(), taker._id.toString(), {
    questionId: q._id.toString(),
    textAnswer: "Frequency changes when source or observer moves.",
    seq: 1,
  });
  const submitted = await submitAttempt(attempt._id.toString(), taker._id.toString());
  return { test, question: q, attempt: submitted.attempt, result: submitted.result };
};

describe("Bug #23 — Manual grading points recalculation, teacher scoping, and self-grading block", () => {
  it("recalculates user points and Result.pointsAwarded after manual grading", async () => {
    const teacher = await makeUser(ROLES.TEACHER, "t1");
    const student = await makeUser(ROLES.STUDENT, "s1");
    const { attempt, question } = await createSubjectiveAttemptFixture({
      creator: teacher,
      taker: student,
    });

    // Before manual grading: 0 points awarded (pending manual)
    const beforeUser = await User.findById(student._id).lean();
    expect(beforeUser.gamification.totalPoints).toBe(0);

    // Teacher grades full marks (4/4 -> CORRECT -> +2 points)
    const graded = await gradeManualResponses(
      attempt._id.toString(),
      [{ questionId: question._id.toString(), manualMarksAwarded: 4 }],
      { actorId: teacher._id.toString() },
      { id: teacher._id.toString(), role: ROLES.TEACHER }
    );

    expect(graded.result.correctCount).toBe(1);
    expect(graded.result.pendingManualCount).toBe(0);
    expect(graded.result.pointsAwarded).toBe(2);

    const afterUser = await User.findById(student._id).lean();
    expect(afterUser.gamification.totalPoints).toBe(2);
    expect(afterUser.gamification.academicPoints).toBe(2);

    // Re-grading to partial marks (2/4 -> PARTIAL -> should adjust to 1 point total, delta -1)
    const regraded = await gradeManualResponses(
      attempt._id.toString(),
      [{ questionId: question._id.toString(), manualMarksAwarded: 2 }],
      { actorId: teacher._id.toString() },
      { id: teacher._id.toString(), role: ROLES.TEACHER }
    );
    expect(regraded.result.partialCount).toBe(1);
    expect(regraded.result.pointsAwarded).toBe(1);
    const afterRegradeUser = await User.findById(student._id).lean();
    expect(afterRegradeUser.gamification.totalPoints).toBe(1);
  });

  it("scopes pending grading queue and grading permission to teacher's own tests (admins see all) and blocks self-grading", async () => {
    const teacherA = await makeUser(ROLES.TEACHER, "ta");
    const teacherB = await makeUser(ROLES.TEACHER, "tb");
    const admin = await makeUser(ROLES.ADMIN, "adm");
    const student = await makeUser(ROLES.STUDENT, "stu");

    const fixA = await createSubjectiveAttemptFixture({ creator: teacherA, taker: student });
    const fixB = await createSubjectiveAttemptFixture({ creator: teacherB, taker: student });
    // TeacherA takes their own test -> self-grading must be blocked!
    const fixSelf = await createSubjectiveAttemptFixture({ creator: teacherA, taker: teacherA });

    // TeacherA only sees fixA (not fixB, and not fixSelf)
    const queueA = await listPendingManualGrading({}, { id: teacherA._id.toString(), role: ROLES.TEACHER });
    const idsA = queueA.items.map((r) => r.attemptId._id.toString());
    expect(idsA).toEqual([fixA.attempt._id.toString()]);

    // Admin sees all 3 pending attempts
    const queueAdmin = await listPendingManualGrading({}, { id: admin._id.toString(), role: ROLES.ADMIN });
    expect(queueAdmin.items.length).toBe(3);

    // TeacherA CANNOT grade TeacherB's test
    await expect(
      gradeManualResponses(
        fixB.attempt._id.toString(),
        [{ questionId: fixB.question._id.toString(), manualMarksAwarded: 4 }],
        { actorId: teacherA._id.toString() },
        { id: teacherA._id.toString(), role: ROLES.TEACHER }
      )
    ).rejects.toThrow(/only grade.*created/i);

    // TeacherA CANNOT self-grade their own attempt
    await expect(
      gradeManualResponses(
        fixSelf.attempt._id.toString(),
        [{ questionId: fixSelf.question._id.toString(), manualMarksAwarded: 4 }],
        { actorId: teacherA._id.toString() },
        { id: teacherA._id.toString(), role: ROLES.TEACHER }
      )
    ).rejects.toThrow(/own.*attempt/i);

    // Admin CAN grade TeacherB's test
    const adminGraded = await gradeManualResponses(
      fixB.attempt._id.toString(),
      [{ questionId: fixB.question._id.toString(), manualMarksAwarded: 4 }],
      { actorId: admin._id.toString() },
      { id: admin._id.toString(), role: ROLES.ADMIN }
    );
    expect(adminGraded.result.pendingManualCount).toBe(0);

    // Bug H3: Notification body must show real totalMarks (e.g. 4/4), never undefined
    const notif = await Notification.findOne({
      userId: student._id,
      type: "GRADING_COMPLETED",
    })
      .sort({ createdAt: -1 })
      .lean();
    expect(notif).toBeTruthy();
    expect(notif.body).toContain("Score: 4/4");
    expect(notif.body).not.toContain("undefined");
  });
});
