import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../../src/app.js";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { User } from "../../src/models/user.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { QUESTION_DOMAINS, QUESTION_TYPES } from "../../src/constants/question.constants.js";
import { assertAnswerSheetQuota, enqueueOcrJob, getOcrJobStatus } from "../../src/services/upload.service.js";
import { bulkCreateQuestions } from "../../src/services/question.service.js";

beforeAll(async () => {
  await connectTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

beforeEach(async () => {
  await clearTestDb();
});

const makeAdmin = async () =>
  User.create({
    fullName: "Bug24 Admin",
    username: `bug24adm_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    email: `bug24adm_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`,
    passwordHash: "hashed",
    role: ROLES.ADMIN,
  });

describe("Bug #24 — Persistent OCR jobs & bulk idempotency, answer-sheet quota require attemptId, avatar rate limit", () => {
  it("persists OCR job state in MongoDB OcrJob collection with TTL", async () => {
    const admin = await makeAdmin();
    const fakePdf = {
      originalname: "sample.txt",
      mimetype: "text/plain",
      buffer: Buffer.from("Q1. What is 2+2? (A) 3 (B) 4"),
    };

    const queued = await enqueueOcrJob(fakePdf, {
      lang: "eng",
      userId: admin._id.toString(),
    });
    expect(queued.jobId).toBeTruthy();

    // Must exist in MongoDB (not only in-memory Map)
    const dbDoc = await mongoose.connection.db
      .collection("ocrjobs")
      .findOne({ jobId: queued.jobId });
    expect(dbDoc).toBeTruthy();
    expect(dbDoc.expiresAt).toBeInstanceOf(Date);

    const status = await getOcrJobStatus(queued.jobId, {
      id: admin._id.toString(),
      role: ROLES.ADMIN,
    });
    expect(status.jobId).toBe(queued.jobId);
  });

  it("persists bulkCreateQuestions idempotency in MongoDB BulkIdempotency collection with TTL", async () => {
    const admin = await makeAdmin();
    const sub = await Subject.create({ name: "Geo", slug: "geo", code: "GEO" });
    const chap = await Chapter.create({ subjectId: sub._id, title: "World", slug: "world" });
    const item = {
      domain: QUESTION_DOMAINS.ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      language: "EN",
      difficulty: "EASY",
      subjectId: sub._id.toString(),
      chapterId: chap._id.toString(),
      content: { text: "Bug24 persistent idempotency capital of France?" },
      options: [
        { key: "A", content: { text: "Paris" } },
        { key: "B", content: { text: "Lyon" } },
      ],
      answer: { correctOptions: ["A"] },
    };

    const idemKey = `bug24-idem-${Date.now()}`;
    const first = await bulkCreateQuestions(
      { items: [item], idempotencyKey: idemKey },
      { actorId: admin._id, actorRole: ROLES.ADMIN },
      ROLES.ADMIN
    );
    expect(first.summary.created).toBe(1);

    const dbDoc = await mongoose.connection.db
      .collection("bulkidempotencies")
      .findOne({ cacheKey: `${admin._id.toString()}:${idemKey}` });
    expect(dbDoc).toBeTruthy();
    expect(dbDoc.expiresAt).toBeInstanceOf(Date);

    const second = await bulkCreateQuestions(
      { items: [item], idempotencyKey: idemKey },
      { actorId: admin._id, actorRole: ROLES.ADMIN },
      ROLES.ADMIN
    );
    expect(second.replayed).toBe(true);
    expect(second.summary.created).toBe(1);
  });

  it("rejects assertAnswerSheetQuota when attemptId is omitted", async () => {
    const admin = await makeAdmin();
    await expect(
      assertAnswerSheetQuota({
        attemptId: null,
        questionId: null,
        userId: admin._id.toString(),
      })
    ).rejects.toThrow(/attemptId is required/i);
  });

  it("applies stricter dedicated rate limit (5 req / 15 min) on unauthenticated POST /uploads/avatar", async () => {
    let lastStatus = 0;
    for (let i = 0; i < 6; i += 1) {
      const res = await request(app)
        .post("/api/v1/uploads/avatar")
        .set("x-test-rate-limit", "1")
        .set("x-forwarded-for", "203.0.113.24");
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });
});
