import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import app from "../../src/app.js";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Exam } from "../../src/models/exam.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Blueprint } from "../../src/models/blueprint.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { BLUEPRINT_STATUSES } from "../../src/constants/pattern.constants.js";

beforeAll(async () => {
  await connectTestDb();
});
afterEach(async () => {
  await clearTestDb();
});
afterAll(async () => {
  await disconnectTestDb();
});

const seedAdminAndCatalogue = async () => {
  const { user: admin, authHeader } = await createAuthenticatedUser({ role: ROLES.ADMIN });

  const examA = await Exam.create({ name: "JEE Main", code: "JEE_MAIN", category: "COMPETITIVE" });
  const examB = await Exam.create({ name: "WBJEE", code: "WBJEE", category: "COMPETITIVE" });

  const math = await Subject.create({ name: "Mathematics", slug: "mathematics", code: "MATH" });
  const phy = await Subject.create({ name: "Physics", slug: "physics", code: "PHY" });

  const chLog = await Chapter.create({
    subjectId: math._id,
    title: "Basic Mathematics and Logarithm",
    slug: "basic-math-log",
  });
  const chQuad = await Chapter.create({
    subjectId: math._id,
    title: "Quadratic Equations",
    slug: "quadratic-equations",
  });
  const chKin = await Chapter.create({
    subjectId: phy._id,
    title: "Kinematics",
    slug: "kinematics",
  });

  return { admin, authHeader, examA, examB, math, phy, chLog, chQuad, chKin };
};

describe("Blueprint Syllabus & Multi-Section Edit (Backend)", () => {
  it("updates examId, multi-section subjectIds/chapterIds, and totalMarks on a DRAFT blueprint", async () => {
    const { authHeader, examA, examB, math, phy, chLog, chQuad, chKin } =
      await seedAdminAndCatalogue();

    const createRes = await request(app)
      .post("/api/v1/blueprints")
      .set("Authorization", authHeader)
      .send({
        domain: "ACADEMIC",
        examId: examA._id.toString(),
        title: "JEE Full Mock",
        code: "JEE_FULL_MOCK",
        durationSeconds: 3600,
        totalMarks: 40,
        sections: [
          {
            key: "MATH_SEC",
            title: "Mathematics",
            order: 1,
            questionCount: 10,
            selectionRules: {
              subjectIds: [math._id.toString()],
              chapterIds: [chLog._id.toString()],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
          },
        ],
      });

    expect(createRes.status).toBe(201);
    const bpId = createRes.body.data.blueprint._id;

    const patchRes = await request(app)
      .patch(`/api/v1/blueprints/${bpId}`)
      .set("Authorization", authHeader)
      .send({
        examId: examB._id.toString(),
        title: "WBJEE Math + Physics Mock",
        totalMarks: 60,
        sections: [
          {
            key: "MATH_SEC",
            title: "Mathematics",
            order: 1,
            questionCount: 10,
            selectionRules: {
              subjectIds: [math._id.toString()],
              chapterIds: [chLog._id.toString(), chQuad._id.toString()],
              questionTypes: ["SINGLE_CORRECT", "NUMERICAL"],
            },
            marking: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
          },
          {
            key: "PHY_SEC",
            title: "Physics",
            order: 2,
            questionCount: 10,
            selectionRules: {
              subjectIds: [phy._id.toString()],
              chapterIds: [chKin._id.toString()],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 2, negative: 0.5, partial: 0, strategy: "EXACT_MATCH" },
          },
        ],
      });

    expect(patchRes.status).toBe(200);
    const updated = patchRes.body.data.blueprint;
    expect(updated.examId.toString()).toBe(examB._id.toString());
    expect(updated.sections).toHaveLength(2);
    expect(updated.sections[0].selectionRules.chapterIds.map(String)).toEqual([
      chLog._id.toString(),
      chQuad._id.toString(),
    ]);
    expect(updated.sections[1].selectionRules.subjectIds.map(String)).toEqual([
      phy._id.toString(),
    ]);
    expect(updated.sections[1].selectionRules.chapterIds.map(String)).toEqual([
      chKin._id.toString(),
    ]);
  });

  it("preserves existing examId when PATCH omits examId, and unlinks examId when empty string or null", async () => {
    const { authHeader, examA, math } = await seedAdminAndCatalogue();

    const createRes = await request(app)
      .post("/api/v1/blueprints")
      .set("Authorization", authHeader)
      .send({
        domain: "ACADEMIC",
        examId: examA._id.toString(),
        title: "Preserve Exam Blueprint",
        code: "PRESERVE_EXAM_BP",
        durationSeconds: 1800,
        totalMarks: 20,
        sections: [
          {
            key: "SEC_A",
            title: "Section A",
            order: 1,
            questionCount: 5,
            selectionRules: {
              subjectIds: [math._id.toString()],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 4, negative: 1 },
          },
        ],
      });
    const bpId = createRes.body.data.blueprint._id;

    // Omit examId -> must keep examA
    const patch1 = await request(app)
      .patch(`/api/v1/blueprints/${bpId}`)
      .set("Authorization", authHeader)
      .send({ title: "Updated Title Only" });
    expect(patch1.status).toBe(200);
    expect(patch1.body.data.blueprint.examId.toString()).toBe(examA._id.toString());

    // Pass examId: "" -> must unlink (null)
    const patch2 = await request(app)
      .patch(`/api/v1/blueprints/${bpId}`)
      .set("Authorization", authHeader)
      .send({ examId: "" });
    expect(patch2.status).toBe(200);
    expect(patch2.body.data.blueprint.examId).toBeNull();
  });

  it("creates v2 DRAFT with updated chapters when editing a PUBLISHED blueprint", async () => {
    const { admin, authHeader, examA, math, chLog, chQuad } = await seedAdminAndCatalogue();

    const bp = await Blueprint.create({
      domain: "ACADEMIC",
      examId: examA._id,
      title: "Published Math Sprint",
      code: "PUB_MATH_SPRINT",
      version: 1,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      durationSeconds: 1800,
      totalMarks: 4,
      sections: [
        {
          key: "MATH_A",
          title: "Math A",
          order: 1,
          questionCount: 1,
          selectionRules: {
            subjectIds: [math._id],
            chapterIds: [chLog._id],
            questionTypes: ["SINGLE_CORRECT"],
          },
          marking: { positive: 4, negative: 1 },
        },
      ],
      createdBy: admin._id,
    });

    const res = await request(app)
      .patch(`/api/v1/blueprints/${bp._id}`)
      .set("Authorization", authHeader)
      .send({
        sections: [
          {
            key: "MATH_A",
            title: "Math A",
            order: 1,
            questionCount: 1,
            selectionRules: {
              subjectIds: [math._id.toString()],
              chapterIds: [chLog._id.toString(), chQuad._id.toString()],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 4, negative: 1 },
          },
        ],
      });

    expect(res.status).toBe(200);
    const v2 = res.body.data.blueprint;
    expect(v2.version).toBe(2);
    expect(v2.status).toBe(BLUEPRINT_STATUSES.DRAFT);
    expect(v2.sections[0].selectionRules.chapterIds.map(String)).toEqual([
      chLog._id.toString(),
      chQuad._id.toString(),
    ]);
  });

  it("rejects non-existent examId, subjectIds, or chapterIds on create and update", async () => {
    const { authHeader, math } = await seedAdminAndCatalogue();
    const fakeId = new mongoose.Types.ObjectId().toString();

    // Non-existent chapterId on create
    const badCreate = await request(app)
      .post("/api/v1/blueprints")
      .set("Authorization", authHeader)
      .send({
        domain: "ACADEMIC",
        title: "Bad Chapter BP",
        code: "BAD_CHAPTER_BP",
        durationSeconds: 1800,
        totalMarks: 20,
        sections: [
          {
            key: "SEC_A",
            title: "Section A",
            order: 1,
            questionCount: 5,
            selectionRules: {
              subjectIds: [math._id.toString()],
              chapterIds: [fakeId],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 4, negative: 1 },
          },
        ],
      });
    expect(badCreate.status).toBe(400);
    expect(badCreate.body.message).toMatch(/chapter/i);

    // Non-existent subjectId on create
    const badSubject = await request(app)
      .post("/api/v1/blueprints")
      .set("Authorization", authHeader)
      .send({
        domain: "ACADEMIC",
        title: "Bad Subject BP",
        code: "BAD_SUBJECT_BP",
        durationSeconds: 1800,
        totalMarks: 20,
        sections: [
          {
            key: "SEC_A",
            title: "Section A",
            order: 1,
            questionCount: 5,
            selectionRules: {
              subjectIds: [fakeId],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 4, negative: 1 },
          },
        ],
      });
    expect(badSubject.status).toBe(400);
    expect(badSubject.body.message).toMatch(/subject/i);

    // Create valid BP, then PATCH with non-existent examId
    const validRes = await request(app)
      .post("/api/v1/blueprints")
      .set("Authorization", authHeader)
      .send({
        domain: "ACADEMIC",
        title: "Valid BP",
        code: "VALID_BP_REF",
        durationSeconds: 1800,
        totalMarks: 20,
        sections: [
          {
            key: "SEC_A",
            title: "Section A",
            order: 1,
            questionCount: 5,
            selectionRules: {
              subjectIds: [math._id.toString()],
              questionTypes: ["SINGLE_CORRECT"],
            },
            marking: { positive: 4, negative: 1 },
          },
        ],
      });
    expect(validRes.status).toBe(201);

    const badPatchExam = await request(app)
      .patch(`/api/v1/blueprints/${validRes.body.data.blueprint._id}`)
      .set("Authorization", authHeader)
      .send({ examId: fakeId });
    expect(badPatchExam.status).toBe(404);
    expect(badPatchExam.body.message).toMatch(/exam/i);
  });
});
