import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { FunArena } from "../../src/models/fun-arena.model.js";
import { NonAcademicQuestion } from "../../src/models/question.model.js";
import { AuditLog } from "../../src/models/audit-log.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";

describe("Phase B3 — Fun Arenas, Spotlights, RBAC, bulk-assign & multi-arena quiz", () => {
  let admin;
  let student;

  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
    student = await createAuthenticatedUser({ role: ROLES.STUDENT });
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  const createFunQuestion = (categorySlug, topicSlug = null, idx = 1) =>
    NonAcademicQuestion.create({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.EASY,
      language: LANGUAGES.EN,
      categorySlug,
      topicSlug,
      content: { text: `Fun Q ${categorySlug} ${topicSlug || "unsorted"} #${idx}` },
      options: [
        { key: "A", content: { text: "Opt A" } },
        { key: "B", content: { text: "Opt B" } },
      ],
      answer: { correctOptionKeys: ["A"] },
      marks: { positive: 2, negative: 0, partial: 0, strategy: "EXACT_MATCH" },
      status: QUESTION_STATUSES.APPROVED,
      createdBy: admin.user._id,
    });

  it("enforces RBAC (student 403 on write) and returns live question counts", async () => {
    const forbidden = await apiRequest()
      .post("/api/v1/fun-arenas")
      .set("Authorization", student.authHeader)
      .send({ name: "Marvel Studios", slug: "marvel-studios", icon: "🛡️", accent: "red" });
    expect(forbidden.status).toBe(403);

    const created = await apiRequest()
      .post("/api/v1/fun-arenas")
      .set("Authorization", admin.authHeader)
      .send({
        name: "Marvel Studios",
        slug: "marvel-studios",
        icon: "🛡️",
        accent: "red",
        spotlights: [{ title: "Iron Man", slug: "iron-man", kind: "movie", year: 2008 }],
      });
    expect(created.status).toBe(201);

    await createFunQuestion("marvel-studios", "iron-man", 1);
    await createFunQuestion("marvel-studios", null, 2);

    const list = await apiRequest().get("/api/v1/fun-arenas");
    expect(list.status).toBe(200);
    const marvel = list.body.data.items.find((a) => a.slug === "marvel-studios");
    expect(marvel.questionCount).toBe(2);
    expect(marvel.unsortedCount).toBe(1);
    expect(marvel.spotlights[0].questionCount).toBe(1);
  });

  it("soft-deletes arena when questions reference it and hard-deletes when empty", async () => {
    const emptyArena = await FunArena.create({ name: "Empty Arena", slug: "empty-arena" });
    const usedArena = await FunArena.create({ name: "Used Arena", slug: "used-arena" });
    await createFunQuestion("used-arena", null, 1);

    const hardRes = await apiRequest()
      .delete(`/api/v1/fun-arenas/${emptyArena._id}`)
      .set("Authorization", admin.authHeader);
    expect(hardRes.status).toBe(200);
    expect(hardRes.body.data.softDeleted).toBe(false);
    expect(await FunArena.findById(emptyArena._id)).toBeNull();

    const softRes = await apiRequest()
      .delete(`/api/v1/fun-arenas/${usedArena._id}`)
      .set("Authorization", admin.authHeader);
    expect(softRes.status).toBe(200);
    expect(softRes.body.data.softDeleted).toBe(true);
    const stillThere = await FunArena.findById(usedArena._id).lean();
    expect(stillThere.isActive).toBe(false);
  });

  it("bulk-assign-spotlight re-tags questions without resetting APPROVED status and logs audit", async () => {
    const q1 = await createFunQuestion("marvel-studios", null, 1);
    const q2 = await createFunQuestion("marvel-studios", null, 2);

    const res = await apiRequest()
      .post("/api/v1/questions/bulk-assign-spotlight")
      .set("Authorization", admin.authHeader)
      .send({
        questionIds: [q1._id.toString(), q2._id.toString()],
        categorySlug: "marvel-studios",
        topicSlug: "iron-man",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.modifiedCount).toBe(2);

    const updated = await NonAcademicQuestion.find({ _id: { $in: [q1._id, q2._id] } }).lean();
    expect(updated.every((q) => q.topicSlug === "iron-man")).toBe(true);
    expect(updated.every((q) => q.status === QUESTION_STATUSES.APPROVED)).toBe(true);

    const audit = await AuditLog.findOne({ action: "QUESTIONS_BULK_SPOTLIGHT_ASSIGNED" }).lean();
    expect(audit).toBeTruthy();
  });

  it("generates custom Fun quizzes filtered by topicSlugs and multi-arena categorySlugs", async () => {
    await createFunQuestion("marvel-studios", "iron-man", 1);
    await createFunQuestion("marvel-studios", "loki", 2);
    await createFunQuestion("cricket", "ipl", 3);

    const spotlightQuiz = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: QUESTION_DOMAINS.NON_ACADEMIC,
        categorySlug: "marvel-studios",
        topicSlugs: ["iron-man"],
        questionCount: 1,
        language: "EN",
      });
    expect(spotlightQuiz.status).toBe(201);
    expect(spotlightQuiz.body.data.test.questionSnapshots).toHaveLength(1);
    expect(spotlightQuiz.body.data.test.questionSnapshots[0].topicSlug).toBe("iron-man");

    const multiQuiz = await apiRequest()
      .post("/api/v1/tests/generate")
      .set("Authorization", student.authHeader)
      .send({
        domain: QUESTION_DOMAINS.NON_ACADEMIC,
        categorySlugs: ["marvel-studios", "cricket"],
        questionCount: 3,
        language: "EN",
      });
    expect(multiQuiz.status).toBe(201);
    expect(multiQuiz.body.data.test.questionSnapshots).toHaveLength(3);
  });
});
