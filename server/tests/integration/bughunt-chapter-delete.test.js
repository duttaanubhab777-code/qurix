import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { clearTestDb, connectTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { Passage } from "../../src/models/passage.model.js";

describe("Chapter deletion protection & empty chapter cleanup", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("blocks deleting a chapter linked to an AcademicQuestion (with proper ObjectId casting) or Passage, and deletes truly empty chapters", async () => {
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "chap_admin@qurix.test",
      username: "chap_admin",
    });

    const math = await Subject.create({
      name: "Mathematics",
      slug: "mathematics",
      code: "MATH",
    });

    const populatedChapter = await Chapter.create({
      subjectId: math._id,
      title: "Basic Mathematics and Logarithm",
      slug: "basic-mathematics-and-logarithm",
    });

    const passageChapter = await Chapter.create({
      subjectId: math._id,
      title: "Basic Mathematics Passage Only",
      slug: "basic-mathematics-passage-only",
    });

    const emptyChapter = await Chapter.create({
      subjectId: math._id,
      title: "Basic Mathematics",
      slug: "basic-mathematics",
    });

    await AcademicQuestion.create({
      type: "SINGLE_CORRECT",
      subjectId: math._id,
      chapterId: populatedChapter._id,
      difficulty: "EASY",
      language: "EN",
      status: "DRAFT",
      content: { text: "What is log10(100)?" },
      options: [
        { key: "A", content: { text: "2" } },
        { key: "B", content: { text: "10" } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: admin.user._id,
    });

    await Passage.create({
      title: "Logarithm Passage",
      subjectId: math._id,
      chapterId: passageChapter._id,
      content: { text: "Consider log properties." },
      createdBy: admin.user._id,
    });

    // 1. Populated chapter (even with DRAFT question) MUST return 409
    const blockedQ = await apiRequest()
      .delete(`/api/v1/chapters/${populatedChapter._id}`)
      .set("Cookie", admin.cookieHeader);
    expect(blockedQ.status).toBe(409);
    expect(blockedQ.body.message).toMatch(/1 question/i);

    // 2. Chapter linked to a Passage MUST return 409
    const blockedP = await apiRequest()
      .delete(`/api/v1/chapters/${passageChapter._id}`)
      .set("Cookie", admin.cookieHeader);
    expect(blockedP.status).toBe(409);
    expect(blockedP.body.message).toMatch(/passage/i);

    // 3. Truly empty chapter MUST delete cleanly (200)
    const deletedEmpty = await apiRequest()
      .delete(`/api/v1/chapters/${emptyChapter._id}`)
      .set("Cookie", admin.cookieHeader);
    expect(deletedEmpty.status).toBe(200);
    expect(await Chapter.findById(emptyChapter._id)).toBeNull();
  });
});
