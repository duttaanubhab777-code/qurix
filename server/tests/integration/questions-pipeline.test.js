import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { getTestApp } from "../helpers/app.helper.js";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { Question } from "../../src/models/question.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { Test } from "../../src/models/test.model.js";
import { TestAttempt } from "../../src/models/attempt.model.js";
import { filterUnreferencedPublicIds } from "../../src/services/cloudinary.service.js";
import { assertAnswerSheetQuota } from "../../src/services/upload.service.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import {
  DIFFICULTY_LEVELS,
  LANGUAGES,
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  SCORING_STRATEGIES,
} from "../../src/constants/question.constants.js";
import { ATTEMPT_STATES } from "../../src/constants/status.constants.js";
import {
  BLUEPRINT_STATUSES,
  TEST_CREATION_MODES,
  TEST_KINDS,
} from "../../src/constants/pattern.constants.js";

const buildValidQuestionPayload = ({ subjectId, chapterId, suffix = "1", status }) => ({
  domain: QUESTION_DOMAINS.ACADEMIC,
  type: QUESTION_TYPES.SINGLE_CORRECT,
  difficulty: DIFFICULTY_LEVELS.MEDIUM,
  language: LANGUAGES.EN,
  subjectId: String(subjectId),
  chapterId: String(chapterId),
  classLevel: "12",
  content: { text: `What is Newton's law example #${suffix}?`, assets: [] },
  options: [
    { key: "A", content: { text: "F = ma", assets: [] } },
    { key: "B", content: { text: "E = mc^2", assets: [] } },
    { key: "C", content: { text: "V = IR", assets: [] } },
    { key: "D", content: { text: "P = IV", assets: [] } },
  ],
  answer: { correctOptions: ["A"] },
  marks: { positive: 4, negative: 1, partial: 0, strategy: SCORING_STRATEGIES.EXACT_MATCH },
  ...(status ? { status } : {}),
});

describe("Phase 2 — Question Pipeline, Asset Ref-Counting, Bulk Import & Quotas (B1–B5, C6)", () => {
  let app;

  beforeAll(async () => {
    await connectTestDb();
    app = getTestApp();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("B1: filterUnreferencedPublicIds protects assets still referenced by another question", async () => {
    const admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
    const subject = await Subject.create({ name: "Physics", slug: "physics", code: "PHY" });
    const chapter = await Chapter.create({ title: "Mechanics", slug: "mechanics", subjectId: subject._id, classLevels: ["11"] });

    const sharedPid = "qurix/question-assets/shared_diagram_1";
    const uniquePid = "qurix/question-assets/unique_diagram_2";

    const q1 = await Question.create({
      domain: QUESTION_DOMAINS.ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      subjectId: subject._id,
      chapterId: chapter._id,
      classLevel: "11",
      content: { text: "Q1 with shared diagram", assets: [{ secureUrl: "https://example.com/1.png", publicId: sharedPid }] },
      options: [
        { key: "A", content: { text: "1", assets: [] } },
        { key: "B", content: { text: "2", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: admin.user._id,
    });

    await Question.create({
      domain: QUESTION_DOMAINS.ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      subjectId: subject._id,
      chapterId: chapter._id,
      classLevel: "11",
      content: { text: "Q2 also using shared diagram", assets: [{ secureUrl: "https://example.com/1.png", publicId: sharedPid }] },
      options: [
        { key: "A", content: { text: "1", assets: [] } },
        { key: "B", content: { text: "2", assets: [] } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: admin.user._id,
    });

    const deletable = await filterUnreferencedPublicIds([sharedPid, uniquePid], {
      excludeQuestionId: q1._id,
    });
    expect(deletable).toEqual([uniquePid]);
    expect(deletable).not.toContain(sharedPid);
  });

  it("B2 & B3: Teacher cannot self-approve on edit, and GET /questions paginates cleanly without $facet", async () => {
    const teacher = await createAuthenticatedUser({ role: ROLES.TEACHER });
    const subject = await Subject.create({ name: "Chemistry", slug: "chemistry", code: "CHEM" });
    const chapter = await Chapter.create({ title: "Atoms", slug: "atoms", subjectId: subject._id, classLevels: ["11"] });

    const createRes = await request(app)
      .post("/api/v1/questions")
      .set("Cookie", teacher.cookieHeader)
      .send(buildValidQuestionPayload({ subjectId: subject._id, chapterId: chapter._id, suffix: "t1", status: QUESTION_STATUSES.APPROVED }));
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.question._id;
    // Teacher cannot approve directly
    expect(createRes.body.data.question.status).not.toBe(QUESTION_STATUSES.APPROVED);

    // Teacher attempting to set APPROVED via PATCH is downgraded to PENDING_REVIEW
    const patchRes = await request(app)
      .patch(`/api/v1/questions/${createdId}`)
      .set("Cookie", teacher.cookieHeader)
      .send({ status: QUESTION_STATUSES.APPROVED });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.question.status).toBe(QUESTION_STATUSES.PENDING_REVIEW);

    // Indexed listQuestions returns questions and accurate pagination meta
    const listRes = await request(app)
      .get("/api/v1/questions?limit=10&page=1")
      .set("Cookie", teacher.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.questions).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);
  });

  it("B5: POST /questions/bulk creates questions in one call with per-item statuses and idempotency replay", async () => {
    const admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
    const subject = await Subject.create({ name: "Maths", slug: "maths", code: "MATH" });
    const chapter = await Chapter.create({ title: "Calculus", slug: "calculus", subjectId: subject._id, classLevels: ["12"] });

    const payload = {
      items: [
        buildValidQuestionPayload({ subjectId: subject._id, chapterId: chapter._id, suffix: "b1" }),
        buildValidQuestionPayload({ subjectId: subject._id, chapterId: chapter._id, suffix: "b2" }),
        // Invalid item (missing options for SINGLE_CORRECT)
        {
          domain: QUESTION_DOMAINS.ACADEMIC,
          type: QUESTION_TYPES.SINGLE_CORRECT,
          difficulty: DIFFICULTY_LEVELS.EASY,
          language: LANGUAGES.EN,
          subjectId: String(subject._id),
          chapterId: String(chapter._id),
          content: { text: "Broken question with no options", assets: [] },
          options: [],
          answer: { correctOptions: [] },
        },
      ],
    };

    const idemKey = "bulk-import-test-key-001";
    const first = await request(app)
      .post("/api/v1/questions/bulk")
      .set("Cookie", admin.cookieHeader)
      .set("Idempotency-Key", idemKey)
      .send(payload);

    expect(first.status).toBe(201);
    expect(first.body.data.summary.created).toBe(2);
    expect(first.body.data.summary.errors).toBe(1);
    expect(first.body.data.results).toHaveLength(3);
    expect(first.body.data.results[0].status).toBe("CREATED");
    expect(first.body.data.results[1].status).toBe("CREATED");
    expect(first.body.data.results[2].status).toBe("ERROR");

    // Replaying with the same Idempotency-Key returns cached result without duplicating rows
    const replay = await request(app)
      .post("/api/v1/questions/bulk")
      .set("Cookie", admin.cookieHeader)
      .set("Idempotency-Key", idemKey)
      .send(payload);

    expect(replay.status).toBe(201);
    expect(replay.body.data.replayed).toBe(true);
    const totalInDb = await Question.countDocuments({});
    expect(totalInDb).toBe(2);
  });

  it("C6: assertAnswerSheetQuota rejects uploads once a question reaches 5 images", async () => {
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const qId = new mongoose.Types.ObjectId();
    const testDoc = await Test.create({
      title: "Subjective Quota Test",
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      creationMode: TEST_CREATION_MODES.MANUAL,
      testKind: TEST_KINDS.FUN_QUIZ,
      language: LANGUAGES.EN,
      sections: [{ key: "BOARD", title: "Board", order: 0 }],
      createdBy: student.user._id,
      durationSeconds: 1800,
      totalMarks: 5,
      isPublic: true,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      questionSnapshots: [
        {
          position: 1,
          questionId: qId,
          sectionKey: "BOARD",
          type: QUESTION_TYPES.SHORT_ANSWER,
          difficulty: DIFFICULTY_LEVELS.MEDIUM,
          contentSnapshot: { text: "Derive Gauss law.", assets: [] },
          optionsSnapshot: [],
          answerSnapshot: {},
          marksSnapshot: { positive: 5, negative: 0, partial: 0, strategy: SCORING_STRATEGIES.MANUAL },
        },
      ],
    });

    const attempt = await TestAttempt.create({
      testId: testDoc._id,
      userId: student.user._id,
      attemptNumber: 1,
      state: ATTEMPT_STATES.IN_PROGRESS,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      responses: [
        {
          questionId: qId,
          sectionKey: "BOARD",
          answerSheetUrls: Array.from(
            { length: 5 },
            (_, i) => `https://example.com/sheet_${i}.jpg`
          ),
        },
      ],
    });

    await expect(
      assertAnswerSheetQuota({ attemptId: attempt._id, questionId: qId, userId: student.user._id })
    ).rejects.toThrow(/Maximum 5 answer sheet/i);
  });
});
