import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { FunArena } from "../../src/models/fun-arena.model.js";
import { NonAcademicQuestion } from "../../src/models/question.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";
import { migrateFunArenas } from "../../scripts/migrate-fun-arenas.js";
import { seedFunArenas } from "../../src/database/seeds/fun-arenas.seed.js";

describe("Phase B3/B5 — migrate-fun-arenas preserves 20 existing marvel-studios questions", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("auto-creates marvel-studios arena and keeps all 20 existing questions queryable", async () => {
    const admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const docs = Array.from({ length: 20 }, (_, i) => ({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      type: QUESTION_TYPES.SINGLE_CORRECT,
      difficulty: DIFFICULTY_LEVELS.MEDIUM,
      language: LANGUAGES.EN,
      categorySlug: "marvel-studios",
      topicSlug: null,
      content: { text: `Marvel MCU Trivia Question #${i + 1}` },
      options: [
        { key: "A", content: { text: "Tony Stark" } },
        { key: "B", content: { text: "Steve Rogers" } },
      ],
      answer: { correctOptionKeys: ["A"] },
      marks: { positive: 2, negative: 0, partial: 0, strategy: "EXACT_MATCH" },
      status: QUESTION_STATUSES.APPROVED,
      createdBy: admin.user._id,
    }));

    await NonAcademicQuestion.insertMany(docs);

    const mig1 = await migrateFunArenas();
    expect(mig1.created).toBe(1);

    const mig2 = await migrateFunArenas();
    expect(mig2.created).toBe(0);
    expect(mig2.alreadyExisted).toBe(1);

    const arena = await FunArena.findOne({ slug: "marvel-studios" }).lean();
    expect(arena).toBeTruthy();
    expect(arena.name).toBe("Marvel Studios");

    const qRes = await apiRequest()
      .get("/api/v1/questions?categorySlug=marvel-studios&limit=50")
      .set("Authorization", admin.authHeader);
    expect(qRes.status).toBe(200);
    expect(qRes.body.data.questions).toHaveLength(20);

    const unsortedRes = await apiRequest()
      .get("/api/v1/questions?categorySlug=marvel-studios&topicSlug=__unsorted__&limit=50")
      .set("Authorization", admin.authHeader);
    expect(unsortedRes.status).toBe(200);
    expect(unsortedRes.body.data.questions).toHaveLength(20);

    // Seed idempotency: admin-edited spotlight title must not be overwritten
    await FunArena.updateOne(
      { slug: "marvel-studios", "spotlights.slug": "iron-man" },
      { $set: { "spotlights.$.title": "Iron Man (2008 Edition)" } }
    );
    await seedFunArenas();
    const afterSeed = await FunArena.findOne({ slug: "marvel-studios" }).lean();
    const ironMan = afterSeed.spotlights.find((s) => s.slug === "iron-man");
    expect(ironMan.title).toBe("Iron Man (2008 Edition)");
  });
});
