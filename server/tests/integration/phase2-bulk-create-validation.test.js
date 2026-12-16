import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { bulkCreateQuestions } from "../../src/services/question.service.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { User } from "../../src/models/user.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";

beforeAll(async () => {
  await connectTestDb();
});

afterEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await disconnectTestDb();
});

describe("Bug #13: bulkCreateQuestions validates each item against createQuestionBodySchema", () => {
  it("returns structured per-item validation errors for invalid items while creating valid items", async () => {
    const admin = await User.create({
      fullName: "Admin",
      username: `adm_bulk_${Date.now()}`,
      email: `adm_bulk_${Date.now()}@qurix.test`,
      passwordHash: "hash",
      role: ROLES.SUPER_ADMIN,
      isEmailVerified: true,
    });
    const subject = await Subject.create({
      name: "Maths",
      slug: `maths-${Date.now()}`,
      code: "MTH",
    });
    const chapter = await Chapter.create({
      subjectId: subject._id,
      title: "Algebra",
      slug: `algebra-${Date.now()}`,
      order: 1,
    });

    const validItem = {
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      difficulty: "EASY",
      language: "EN",
      subjectId: subject._id.toString(),
      chapterId: chapter._id.toString(),
      content: { text: "What is 2 + 2?" },
      options: [
        { key: "A", content: { text: "3" } },
        { key: "B", content: { text: "4" } },
      ],
      answer: { correctOptions: ["B"] },
    };

    // Invalid item: passageOrder without passageId + invalid asset URL + estimatedTimeSec < 5
    // Without Zod single-create validation, Mongoose/service would either accept or miss Zod rules!
    const invalidItem = {
      ...validItem,
      content: {
        text: "Invalid asset URL and passageOrder without passageId",
        assets: [{ publicId: "p1", secureUrl: "not-a-valid-url" }],
      },
      estimatedTimeSec: 1, // min is 5 in createQuestionSchema
      passageOrder: 2, // forbidden without passageId in createQuestionSchema
    };

    const res = await bulkCreateQuestions(
      { items: [validItem, invalidItem] },
      { actorId: admin._id, actorRole: ROLES.SUPER_ADMIN },
      ROLES.SUPER_ADMIN
    );

    expect(res.summary.created).toBe(1);
    expect(res.summary.errors).toBe(1);
    expect(res.results[0].status).toBe("CREATED");
    expect(res.results[1].status).toBe("ERROR");
    expect(Array.isArray(res.results[1].fieldErrors)).toBe(true);
    expect(res.results[1].fieldErrors.length).toBeGreaterThanOrEqual(2);
  });
});
