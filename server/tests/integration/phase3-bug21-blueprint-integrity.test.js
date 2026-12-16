import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { Blueprint } from "../../src/models/blueprint.model.js";
import {
  createBlueprint,
  updateBlueprint,
  updateBlueprintStatus,
} from "../../src/services/blueprint.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { BLUEPRINT_STATUSES } from "../../src/constants/pattern.constants.js";

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

const createAdminAndSubject = async () => {
  const admin = await User.create({
    fullName: "Admin",
    username: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@qurix.test`,
    passwordHash: "hash",
    role: ROLES.ADMIN,
    isEmailVerified: true,
    isActive: true,
  });
  const subject = await Subject.create({ name: "Math", slug: `math-${Date.now()}`, code: `M${Date.now().toString().slice(-4)}` });
  const chapter = await Chapter.create({ subjectId: subject._id, title: "Algebra", slug: `alg-${Date.now()}` });
  return { admin, subject, chapter };
};

describe("Bug #21 — Blueprint integrity validation & versioning on published edit", () => {
  it("rejects mismatched totalMarks, attemptLimit > questionCount, and duplicate section keys", async () => {
    const { admin } = await createAdminAndSubject();

    // 1. Mismatched totalMarks (10 * 4 = 40, not 100)
    await expect(
      createBlueprint(
        {
          domain: "ACADEMIC",
          title: "Bad Total Marks",
          code: "BAD_TOTAL",
          durationSeconds: 1800,
          totalMarks: 100,
          sections: [{
            key: "SEC_A",
            title: "Sec A",
            order: 1,
            questionCount: 10,
            selectionRules: { questionTypes: ["SINGLE_CORRECT"] },
            marking: { positive: 4, negative: 1 },
          }],
        },
        { actorId: admin._id.toString() }
      )
    ).rejects.toThrow(/totalMarks/i);

    // 2. attemptLimit > questionCount
    await expect(
      createBlueprint(
        {
          domain: "ACADEMIC",
          title: "Bad Attempt Limit",
          code: "BAD_LIMIT",
          durationSeconds: 1800,
          totalMarks: 40,
          sections: [{
            key: "SEC_A",
            title: "Sec A",
            order: 1,
            questionCount: 10,
            attemptLimit: 12,
            selectionRules: { questionTypes: ["SINGLE_CORRECT"] },
            marking: { positive: 4, negative: 1 },
          }],
        },
        { actorId: admin._id.toString() }
      )
    ).rejects.toThrow(/attemptLimit/i);

    // 3. Duplicate section keys
    await expect(
      createBlueprint(
        {
          domain: "ACADEMIC",
          title: "Dup Keys",
          code: "DUP_KEYS",
          durationSeconds: 1800,
          totalMarks: 80,
          sections: [
            {
              key: "SEC_A",
              title: "Sec A1",
              order: 1,
              questionCount: 10,
              selectionRules: { questionTypes: ["SINGLE_CORRECT"] },
              marking: { positive: 4, negative: 1 },
            },
            {
              key: "SEC_A",
              title: "Sec A2",
              order: 2,
              questionCount: 10,
              selectionRules: { questionTypes: ["SINGLE_CORRECT"] },
              marking: { positive: 4, negative: 1 },
            },
          ],
        },
        { actorId: admin._id.toString() }
      )
    ).rejects.toThrow(/duplicate section key/i);
  });

  it("blocks publishing a blueprint when not enough approved questions exist", async () => {
    const { admin, subject, chapter } = await createAdminAndSubject();
    const bp = await createBlueprint(
      {
        domain: "ACADEMIC",
        title: "Need 2 Questions",
        code: "NEED_TWO",
        durationSeconds: 1800,
        totalMarks: 8,
        sections: [{
          key: "SEC_A",
          title: "Sec A",
          order: 1,
          questionCount: 2,
          selectionRules: { subjectIds: [subject._id.toString()], questionTypes: ["SINGLE_CORRECT"] },
          marking: { positive: 4, negative: 1 },
        }],
      },
      { actorId: admin._id.toString() }
    );

    // Only 1 approved question -> publish should fail
    await AcademicQuestion.create({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      language: "EN",
      subjectId: subject._id,
      chapterId: chapter._id,
      status: "APPROVED",
      content: { text: "Q1", assets: [] },
      options: [{ key: "A", content: { text: "1" } }, { key: "B", content: { text: "2" } }],
      answer: { correctOptions: ["A"] },
      createdBy: admin._id,
      contentHash: `h1_${Date.now()}`,
    });

    await expect(
      updateBlueprintStatus(bp._id.toString(), BLUEPRINT_STATUSES.PUBLISHED)
    ).rejects.toThrow(/enough approved questions|insufficient approved questions/i);

    // Add 2nd approved question -> publish succeeds
    await AcademicQuestion.create({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      language: "EN",
      subjectId: subject._id,
      chapterId: chapter._id,
      status: "APPROVED",
      content: { text: "Q2", assets: [] },
      options: [{ key: "A", content: { text: "1" } }, { key: "B", content: { text: "2" } }],
      answer: { correctOptions: ["A"] },
      createdBy: admin._id,
      contentHash: `h2_${Date.now()}`,
    });

    const published = await updateBlueprintStatus(bp._id.toString(), BLUEPRINT_STATUSES.PUBLISHED);
    expect(published.status).toBe(BLUEPRINT_STATUSES.PUBLISHED);
  });

  it("creates a new DRAFT version (version + 1) when editing a PUBLISHED blueprint instead of mutating in place", async () => {
    const { admin, subject, chapter } = await createAdminAndSubject();
    await AcademicQuestion.create({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      language: "EN",
      subjectId: subject._id,
      chapterId: chapter._id,
      status: "APPROVED",
      content: { text: "Q1", assets: [] },
      options: [{ key: "A", content: { text: "1" } }, { key: "B", content: { text: "2" } }],
      answer: { correctOptions: ["A"] },
      createdBy: admin._id,
      contentHash: `h3_${Date.now()}`,
    });

    const bpV1 = await createBlueprint(
      {
        domain: "ACADEMIC",
        title: "Official Blueprint v1",
        code: "OFFICIAL_BP",
        durationSeconds: 1800,
        totalMarks: 4,
        sections: [{
          key: "SEC_A",
          title: "Sec A",
          order: 1,
          questionCount: 1,
          selectionRules: { subjectIds: [subject._id.toString()], questionTypes: ["SINGLE_CORRECT"] },
          marking: { positive: 4, negative: 1 },
        }],
      },
      { actorId: admin._id.toString() }
    );
    await updateBlueprintStatus(bpV1._id.toString(), BLUEPRINT_STATUSES.PUBLISHED);

    const edited = await updateBlueprint(bpV1._id.toString(), {
      title: "Official Blueprint v2",
    });

    expect(edited._id.toString()).not.toBe(bpV1._id.toString());
    expect(edited.version).toBe(2);
    expect(edited.status).toBe(BLUEPRINT_STATUSES.DRAFT);
    expect(edited.title).toBe("Official Blueprint v2");

    // Original v1 must remain intact and PUBLISHED
    const reloadedV1 = await Blueprint.findById(bpV1._id).lean();
    expect(reloadedV1.title).toBe("Official Blueprint v1");
    expect(reloadedV1.status).toBe(BLUEPRINT_STATUSES.PUBLISHED);
    expect(reloadedV1.version).toBe(1);
  });
});
