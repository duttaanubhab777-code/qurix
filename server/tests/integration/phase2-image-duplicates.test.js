import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { assetInputSchema } from "../../src/validators/passage.validator.js";
import { computeQuestionContentHash } from "../../src/utils/question-rules.js";
import {
  createQuestion,
  checkDuplicateQuestion,
  bulkCheckDuplicateQuestions,
} from "../../src/services/question.service.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { User } from "../../src/models/user.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

const createFixture = async () => {
  const admin = await User.create({
    fullName: "Admin User",
    username: `adm_${Date.now()}`,
    email: `adm_${Date.now()}@qurix.test`,
    passwordHash: "hash",
    role: ROLES.SUPER_ADMIN,
    isEmailVerified: true,
  });
  const subject = await Subject.create({
    name: "Physics",
    slug: `physics-${Date.now()}`,
    code: "PHY",
  });
  const chapter = await Chapter.create({
    subjectId: subject._id,
    title: "Optics",
    slug: `optics-${Date.now()}`,
    order: 1,
  });
  return { admin, subject, chapter };
};

describe("Bug #12: Image duplicate detection (SHA-256 + Cloudinary phash)", () => {
  it("accepts sha256 and phash in assetInputSchema and stores them on Question", async () => {
    const sha = "a".repeat(64);
    const phash = "1234567890abcdef";
    const parsed = assetInputSchema.parse({
      publicId: "qurix/question-assets/img_1",
      secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/img_1.png",
      sha256: sha,
      phash,
    });
    expect(parsed.sha256).toBe(sha);
    expect(parsed.phash).toBe(phash);
  });

  it("detects identical re-uploaded image with different publicId via SHA-256", async () => {
    const { admin, subject, chapter } = await createFixture();
    const sha = "b".repeat(64);

    const basePayload = {
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      language: "EN",
      subjectId: subject._id.toString(),
      chapterId: chapter._id.toString(),
      content: {
        text: "Find the current in the circuit shown.",
        assets: [
          {
            publicId: "qurix/question-assets/upload_first",
            secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/upload_first.png",
            sha256: sha,
            phash: "ffffffff00000000",
          },
        ],
      },
      options: [
        { key: "A", content: { text: "1 A" } },
        { key: "B", content: { text: "2 A" } },
      ],
      answer: { correctOptions: ["A"] },
    };

    const created = await createQuestion(
      basePayload,
      { actorId: admin._id, actorRole: ROLES.SUPER_ADMIN },
      ROLES.SUPER_ADMIN
    );
    expect(created.content.assets[0].sha256).toBe(sha);
    expect(created.content.assets[0].phash).toBe("ffffffff00000000");

    // Re-uploaded identical file gets a brand-new publicId, same sha256
    const reuploadPayload = {
      ...basePayload,
      content: {
        text: "Find the current in the circuit shown.",
        assets: [
          {
            publicId: "qurix/question-assets/upload_second_new_id",
            secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/upload_second_new_id.png",
            sha256: sha,
            phash: "ffffffff00000000",
          },
        ],
      },
    };

    expect(computeQuestionContentHash(basePayload)).toBe(
      computeQuestionContentHash(reuploadPayload)
    );

    const check = await checkDuplicateQuestion(reuploadPayload);
    expect(check.isDuplicate).toBe(true);
    expect(check.existingQuestion._id.toString()).toBe(created._id.toString());
  });

  it("flags resized/recompressed image copies via phash Hamming distance as possible duplicate without auto-blocking", async () => {
    const { admin, subject, chapter } = await createFixture();

    await createQuestion(
      {
        domain: "ACADEMIC",
        type: "SINGLE_CORRECT",
        difficulty: "MEDIUM",
        language: "EN",
        subjectId: subject._id.toString(),
        chapterId: chapter._id.toString(),
        content: {
          text: "",
          assets: [
            {
              publicId: "qurix/question-assets/orig_img",
              secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/orig_img.png",
              sha256: "c".repeat(64),
              phash: "0f0f0f0f0f0f0f0f",
            },
          ],
        },
        options: [
          { key: "A", content: { text: "10" } },
          { key: "B", content: { text: "20" } },
        ],
        answer: { correctOptions: ["A"] },
      },
      { actorId: admin._id, actorRole: ROLES.SUPER_ADMIN },
      ROLES.SUPER_ADMIN
    );

    // Resized copy: different sha256, phash differs by only 1 bit (0f -> 0e)
    const resizedPayload = {
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      language: "EN",
      subjectId: subject._id.toString(),
      chapterId: chapter._id.toString(),
      content: {
        text: "",
        assets: [
          {
            publicId: "qurix/question-assets/resized_img",
            secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/resized_img.png",
            sha256: "d".repeat(64),
            phash: "0f0f0f0f0f0f0f0e",
          },
        ],
      },
      options: [
        { key: "A", content: { text: "10" } },
        { key: "B", content: { text: "20" } },
      ],
      answer: { correctOptions: ["A"] },
    };

    const check = await checkDuplicateQuestion(resizedPayload);
    // Must NOT auto-block (isDuplicate stays false), only flag possibleDuplicate
    expect(check.isDuplicate).toBe(false);
    expect(check.possibleDuplicate).toBe(true);
    expect(check.possibleImageDuplicates.length).toBeGreaterThanOrEqual(1);

    const bulk = await bulkCheckDuplicateQuestions({
      subjectId: subject._id.toString(),
      chapterId: chapter._id.toString(),
      items: [resizedPayload],
    });
    expect(bulk.results[0].status).toBe("POSSIBLE_IMAGE_DUPLICATE");
  });
});
