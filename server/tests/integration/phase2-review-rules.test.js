import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createQuestion, updateQuestion } from "../../src/services/question.service.js";
import { createManualTest } from "../../src/services/test.service.js";
import { AppSetting } from "../../src/models/app-setting.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { User } from "../../src/models/user.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { QUESTION_STATUSES } from "../../src/constants/question.constants.js";

beforeAll(async () => {
  await connectTestDb();
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

const setupFixture = async () => {
  const ts = Date.now();
  const [teacher, admin, superAdmin] = await Promise.all([
    User.create({
      fullName: "Teacher One",
      username: `t_${ts}`,
      email: `t_${ts}@qurix.test`,
      passwordHash: "hash",
      role: ROLES.TEACHER,
      isEmailVerified: true,
    }),
    User.create({
      fullName: "Admin One",
      username: `a_${ts}`,
      email: `a_${ts}@qurix.test`,
      passwordHash: "hash",
      role: ROLES.ADMIN,
      isEmailVerified: true,
    }),
    User.create({
      fullName: "Super Admin",
      username: `sa_${ts}`,
      email: `sa_${ts}@qurix.test`,
      passwordHash: "hash",
      role: ROLES.SUPER_ADMIN,
      isEmailVerified: true,
    }),
  ]);
  const subject = await Subject.create({ name: "Chemistry", slug: `chem-${ts}`, code: "CHM" });
  const chapter1 = await Chapter.create({ subjectId: subject._id, title: "Atomic", slug: `atomic-${ts}`, order: 1 });
  const chapter2 = await Chapter.create({ subjectId: subject._id, title: "Bonding", slug: `bonding-${ts}`, order: 2 });
  return { teacher, admin, superAdmin, subject, chapter1, chapter2 };
};

const makeQuestionPayload = (subject, chapter, extra = {}) => ({
  domain: "ACADEMIC",
  type: "SINGLE_CORRECT",
  difficulty: "MEDIUM",
  language: "EN",
  subjectId: subject._id.toString(),
  chapterId: chapter._id.toString(),
  content: { text: `Question text ${Math.random()}` },
  options: [
    { key: "A", content: { text: "Opt A" } },
    { key: "B", content: { text: "Opt B" } },
  ],
  answer: { correctOptions: ["A"] },
  ...extra,
});

describe("Bug #14: Unified status & review rules across create, update, and manual test publish", () => {
  it("prevents ADMIN from creating a question directly as APPROVED when allowSelfApprove is false", async () => {
    const { admin, subject, chapter1 } = await setupFixture();
    await AppSetting.create({ key: "global", allowSelfApprove: false });

    const created = await createQuestion(
      makeQuestionPayload(subject, chapter1, { status: QUESTION_STATUSES.APPROVED }),
      { actorId: admin._id, actorRole: ROLES.ADMIN },
      ROLES.ADMIN
    );

    expect(created.status).toBe(QUESTION_STATUSES.PENDING_REVIEW);
  });

  it("forces re-review when a teacher edits marks/difficulty/chapter/type of an APPROVED question and blocks ARCHIVED via PATCH", async () => {
    const { teacher, superAdmin, subject, chapter1, chapter2 } = await setupFixture();

    const created = await createQuestion(
      makeQuestionPayload(subject, chapter1, { status: QUESTION_STATUSES.DRAFT }),
      { actorId: teacher._id, actorRole: ROLES.TEACHER },
      ROLES.TEACHER
    );

    // Super admin approves the teacher's question
    await updateQuestion(
      created._id,
      { status: QUESTION_STATUSES.APPROVED },
      { actorId: superAdmin._id, actorRole: ROLES.SUPER_ADMIN },
      { id: superAdmin._id.toString(), role: ROLES.SUPER_ADMIN }
    );

    // Teacher tries to set status to ARCHIVED via PATCH -> must be forbidden
    await expect(
      updateQuestion(
        created._id,
        { status: QUESTION_STATUSES.ARCHIVED },
        { actorId: teacher._id, actorRole: ROLES.TEACHER },
        { id: teacher._id.toString(), role: ROLES.TEACHER }
      )
    ).rejects.toThrow(/ARCHIVED|status|forbidden/i);

    // Teacher changes marks, difficulty, and chapter -> must return to PENDING_REVIEW
    const edited = await updateQuestion(
      created._id,
      {
        difficulty: "HARD",
        chapterId: chapter2._id.toString(),
        marks: { positive: 10, negative: 2, partial: false },
      },
      { actorId: teacher._id, actorRole: ROLES.TEACHER },
      { id: teacher._id.toString(), role: ROLES.TEACHER }
    );
    expect(edited.status).toBe(QUESTION_STATUSES.PENDING_REVIEW);
  });

  it("prevents a TEACHER from publishing a public test via createManualTest", async () => {
    const { teacher, superAdmin, subject, chapter1 } = await setupFixture();

    const approvedQ = await createQuestion(
      makeQuestionPayload(subject, chapter1, { status: QUESTION_STATUSES.APPROVED }),
      { actorId: superAdmin._id, actorRole: ROLES.SUPER_ADMIN },
      ROLES.SUPER_ADMIN
    );

    const test = await createManualTest(
      {
        title: "Teacher Manual Test",
        domain: "ACADEMIC",
        testKind: "CURATED_PAPER",
        language: "EN",
        durationSeconds: 1800,
        isPublic: true,
        sections: [
          {
            key: "SEC1",
            title: "Section 1",
            order: 0,
            questionIds: [approvedQ._id.toString()],
          },
        ],
      },
      { actorId: teacher._id, actorRole: ROLES.TEACHER }
    );

    expect(test.isPublic).toBe(false);
  });
});
