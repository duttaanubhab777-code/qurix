import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import {
  createQuestion,
  checkDuplicateQuestion,
  bulkCheckDuplicateQuestions,
} from "../../src/services/question.service.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { User } from "../../src/models/user.model.js";
import { Question } from "../../src/models/question.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { assetInputSchema } from "../../src/validators/passage.validator.js";

beforeAll(async () => { await connectTestDb(); });
afterEach(async () => { await clearTestDb(); });
afterAll(async () => { await disconnectTestDb(); });

const createFixture = async () => {
  const admin = await User.create({
    fullName: "Admin User",
    username: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    email: `adm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@qurix.test`,
    passwordHash: "hash",
    role: ROLES.SUPER_ADMIN,
    isEmailVerified: true,
    isActive: true,
  });
  const subject = await Subject.create({
    name: "Physics",
    slug: `physics-${Date.now()}`,
    code: `PHY${Date.now().toString().slice(-4)}`,
  });
  const chapter = await Chapter.create({
    subjectId: subject._id,
    title: "Circular Motion",
    slug: `circular-${Date.now()}`,
  });
  return {
    actor: { id: admin._id.toString(), role: ROLES.SUPER_ADMIN },
    subjectId: subject._id.toString(),
    chapterId: chapter._id.toString(),
  };
};

describe("Bug #12(c) — Image-vs-Text duplicate detection via Tesseract OCR text (flag-only)", () => {
  it("flags an image-only question as possibleDuplicate (never auto-blocked) when its OCR text matches an existing text question", async () => {
    const { actor, subjectId, chapterId } = await createFixture();
    const existingText =
      "A particle moves in a circle of radius 5 meters with constant speed 10 m/s. Find the centripetal acceleration.";

    // Verify validator accepts ocrText
    const parsedAsset = assetInputSchema.parse({
      publicId: "qurix/question-assets/ocr-img-1",
      secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/ocr-img-1.png",
      role: "QUESTION_IMAGE",
      ocrText: "A particle moves in a circle of radius 5 meters with constant speed 10 m/s Find the centripetal acceleration",
    });
    expect(parsedAsset.ocrText).toContain("centripetal acceleration");

    // 1. Existing text question
    await createQuestion(
      {
        domain: "ACADEMIC",
        type: "SINGLE_CORRECT",
        language: "EN",
        subjectId,
        chapterId,
        content: { text: existingText, assets: [] },
        options: [
          { key: "A", content: { text: "10 m/s^2" } },
          { key: "B", content: { text: "20 m/s^2" } },
        ],
        answer: { correctOptions: ["B"] },
      },
      { actorId: actor.id },
      actor.role
    );

    // 2. Incoming image-only question with Tesseract ocrText
    const imagePayload = {
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      subjectId,
      chapterId,
      content: {
        text: "",
        assets: [parsedAsset],
      },
      options: [
        { key: "A", content: { text: "10 m/s^2" } },
        { key: "B", content: { text: "20 m/s^2" } },
      ],
      answer: { correctOptions: ["B"] },
    };

    const dupCheck = await checkDuplicateQuestion(imagePayload);
    expect(dupCheck.isDuplicate).toBe(false); // Flag-only, never auto-blocked
    expect(dupCheck.possibleDuplicate).toBe(true);
    expect(dupCheck.possibleImageDuplicates.length).toBeGreaterThanOrEqual(1);
    expect(dupCheck.possibleImageDuplicates[0].matchType).toBe("IMAGE_TEXT_OCR");

    // 3. Creation succeeds (never auto-blocked) and persists ocrText
    const created = await createQuestion(imagePayload, { actorId: actor.id }, actor.role);
    const savedDoc = await Question.findById(created._id).lean();
    expect(savedDoc.content.assets[0].ocrText).toContain("centripetal acceleration");
  });

  it("flags an incoming text question when it matches an existing image-only question's stored OCR text", async () => {
    const { actor, subjectId, chapterId } = await createFixture();
    const ocrText =
      "Calculate the escape velocity from the surface of a planet of mass M and radius R using gravitational constant G.";

    await createQuestion(
      {
        domain: "ACADEMIC",
        type: "SINGLE_CORRECT",
        language: "EN",
        subjectId,
        chapterId,
        content: {
          text: "",
          assets: [
            {
              publicId: "qurix/question-assets/ocr-img-2",
              secureUrl: "https://res.cloudinary.com/demo/image/upload/v1/qurix/question-assets/ocr-img-2.png",
              role: "QUESTION_IMAGE",
              ocrText,
            },
          ],
        },
        options: [
          { key: "A", content: { text: "sqrt(2GM/R)" } },
          { key: "B", content: { text: "sqrt(GM/R)" } },
        ],
        answer: { correctOptions: ["A"] },
      },
      { actorId: actor.id },
      actor.role
    );

    const textDup = await checkDuplicateQuestion({
      domain: "ACADEMIC",
      type: "SINGLE_CORRECT",
      language: "EN",
      content: {
        text: "Calculate the escape velocity from the surface of a planet of mass M and radius R using gravitational constant G",
        assets: [],
      },
      options: [
        { key: "A", content: { text: "sqrt(2GM/R)" } },
        { key: "B", content: { text: "sqrt(GM/R)" } },
      ],
    });

    expect(textDup.isDuplicate).toBe(false);
    expect(textDup.possibleDuplicate).toBe(true);
    expect(textDup.possibleImageDuplicates[0].matchType).toBe("IMAGE_TEXT_OCR");

    const bulkRes = await bulkCheckDuplicateQuestions({
      subjectId,
      chapterId,
      items: [
        {
          domain: "ACADEMIC",
          type: "SINGLE_CORRECT",
          language: "EN",
          content: {
            text: "Calculate the escape velocity from the surface of a planet of mass M and radius R using gravitational constant G",
            assets: [],
          },
          options: [
            { key: "A", content: { text: "sqrt(2GM/R)" } },
            { key: "B", content: { text: "sqrt(GM/R)" } },
          ],
        },
      ],
    });
    expect(bulkRes.results[0].status).toBe("POSSIBLE_IMAGE_TEXT_DUPLICATE");
  });
});
