import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Exam } from "../../src/models/exam.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Blueprint } from "../../src/models/blueprint.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { EXAM_CATEGORIES } from "../../src/constants/exam.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";
import { BLUEPRINT_STATUSES } from "../../src/constants/pattern.constants.js";

describe("Phase B2 — Class-level filtering on blueprints, subjects, chapters, custom tests", () => {
  let student;
  let admin;
  let jeeExam;
  let board12Exam;
  let phy;
  let bio;
  let ch11;
  let ch12;

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    admin = await createAuthenticatedUser({ role: ROLES.ADMIN });

    jeeExam = await Exam.create({
      name: "JEE Main",
      code: "JEE_MAIN",
      category: EXAM_CATEGORIES.COMPETITIVE,
    });
    board12Exam = await Exam.create({
      name: "WBCHSE Class 12",
      code: "WBCHSE_12",
      category: EXAM_CATEGORIES.BOARD,
    });

    phy = await Subject.create({ name: "Physics", slug: "physics", code: "PHY" });
    bio = await Subject.create({ name: "Biology", slug: "biology", code: "BIO" });

    ch11 = await Chapter.create({
      subjectId: phy._id,
      title: "Kinematics",
      slug: "kinematics",
      classLevels: ["11"],
      term: "SEM_1",
    });
    ch12 = await Chapter.create({
      subjectId: phy._id,
      title: "Electrostatics",
      slug: "electrostatics",
      classLevels: ["12"],
      term: "SEM_3",
    });
    await Chapter.create({
      subjectId: bio._id,
      title: "Cell Biology",
      slug: "cell-biology",
      classLevels: ["11"],
      term: "SEM_1",
    });
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("filters blueprints by classLevel (empty classLevels matches all) and examIds", async () => {
    const baseSection = {
      key: "SEC_A",
      title: "Main",
      order: 0,
      questionCount: 1,
      selectionRules: {
        subjectIds: [phy._id],
        questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
      },
      marking: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
    };

    await Blueprint.create([
      {
        domain: QUESTION_DOMAINS.ACADEMIC,
        examId: jeeExam._id,
        classLevels: [],
        title: "JEE Full Mock",
        code: "JEE_FULL",
        status: BLUEPRINT_STATUSES.PUBLISHED,
        durationSeconds: 3600,
        totalMarks: 4,
        sections: [baseSection],
        createdBy: admin.user._id,
      },
      {
        domain: QUESTION_DOMAINS.ACADEMIC,
        examId: board12Exam._id,
        classLevels: ["12"],
        term: "SEM_3",
        title: "WBCHSE 12 Sem 3",
        code: "WB_12_S3",
        status: BLUEPRINT_STATUSES.PUBLISHED,
        durationSeconds: 1800,
        totalMarks: 4,
        sections: [baseSection],
        createdBy: admin.user._id,
      },
    ]);

    const c11 = await apiRequest()
      .get("/api/v1/blueprints?classLevel=11")
      .set("Authorization", student.authHeader);
    expect(c11.status).toBe(200);
    expect(c11.body.data.blueprints.map((b) => b.code)).toEqual(["JEE_FULL"]);

    const c12 = await apiRequest()
      .get(`/api/v1/blueprints?classLevel=12&examIds=${board12Exam._id}`)
      .set("Authorization", student.authHeader);
    expect(c12.status).toBe(200);
    expect(c12.body.data.blueprints.map((b) => b.code)).toEqual(["WB_12_S3"]);
  });

  it("filters subjects by classLevel using active chapters", async () => {
    const res12 = await apiRequest()
      .get("/api/v1/subjects?classLevel=12")
      .set("Authorization", student.authHeader);
    expect(res12.status).toBe(200);
    expect(res12.body.data.subjects.map((s) => s.code)).toEqual(["PHY"]);

    const res11 = await apiRequest()
      .get("/api/v1/subjects?classLevel=11")
      .set("Authorization", student.authHeader);
    expect(res11.status).toBe(200);
    expect(res11.body.data.subjects.map((s) => s.code).sort()).toEqual(["BIO", "PHY"]);
  });

  it("custom test builder respects classLevels while keeping legacy untagged-class questions selectable", async () => {
    const mkQ = (text, classLevels, chapterId) => ({
      domain: QUESTION_DOMAINS.ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.MEDIUM,
      language: LANGUAGES.EN,
      subjectId: phy._id,
      chapterId,
      academic: { examIds: [jeeExam._id], classLevels },
      content: { text },
      options: [
        { key: "A", content: { text: "1" } },
        { key: "B", content: { text: "2" } },
      ],
      answer: { correctOptionKeys: ["A"] },
      marks: { positive: 4, negative: 1, partial: 0, strategy: "EXACT_MATCH" },
      status: QUESTION_STATUSES.APPROVED,
      createdBy: admin.user._id,
    });

    await AcademicQuestion.create([
      mkQ("Class 11 Q", ["11"], ch11._id),
      mkQ("Class 12 Q", ["12"], ch12._id),
      mkQ("Legacy untagged Q", [], ch12._id),
    ]);

    const res = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: QUESTION_DOMAINS.ACADEMIC,
        subjectIds: [phy._id.toString()],
        classLevels: ["12"],
        questionCount: 2,
        language: "EN",
      });

    expect(res.status).toBe(201);
    const texts = res.body.data.test.questionSnapshots.map((q) => q.contentSnapshot.text);
    expect(texts).not.toContain("Class 11 Q");
    expect(texts).toContain("Class 12 Q");
    expect(texts).toContain("Legacy untagged Q");
    expect(res.body.data.test.filters.classLevels).toEqual(["12"]);
  });
});
