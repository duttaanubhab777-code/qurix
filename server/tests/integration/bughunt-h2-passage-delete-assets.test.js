import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";

const destroyMock = vi.fn().mockResolvedValue({ destroyed: 1 });

vi.mock("../../src/services/cloudinary.service.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    destroyAssetsByPublicIds: (...args) => destroyMock(...args),
  };
});

import { clearTestDb, connectTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { Passage } from "../../src/models/passage.model.js";
import { Test } from "../../src/models/test.model.js";
import { deletePassage } from "../../src/services/passage.service.js";

describe("Bug Hunt H2 — deletePassage preserves Cloudinary assets still referenced by Test.passageSnapshots", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
    destroyMock.mockClear();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("only destroys unreferenced publicIds and keeps assets referenced by Test.passageSnapshots", async () => {
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "h2_admin@qurix.test",
      username: "h2_admin",
    });

    const sharedPublicId = "qurix/passages/shared_in_test_snapshot";
    const orphanPublicId = "qurix/passages/only_in_deleted_passage";

    const passage = await Passage.create({
      title: "Passage with shared + orphan assets",
      content: {
        text: "Read carefully",
        assets: [
          {
            publicId: sharedPublicId,
            secureUrl: "https://res.cloudinary.com/demo/image/upload/shared.png",
            role: "QUESTION_IMAGE",
          },
          {
            publicId: orphanPublicId,
            secureUrl: "https://res.cloudinary.com/demo/image/upload/orphan.png",
            role: "QUESTION_IMAGE",
          },
        ],
      },
      createdBy: admin.user._id,
    });

    await Test.create({
      title: "Historical Test with Passage Snapshot",
      testKind: "FULL_SYLLABUS",
      durationSeconds: 600,
      totalQuestions: 1,
      totalMarks: 4,
      createdBy: admin.user._id,
      questionSnapshots: [
        {
          questionId: new mongoose.Types.ObjectId(),
          sectionKey: "SEC_A",
          position: 1,
          type: "SINGLE_CORRECT",
          difficulty: "EASY",
          contentSnapshot: { text: "Q1" },
          optionsSnapshot: [
            { key: "A", content: { text: "1" } },
            { key: "B", content: { text: "2" } },
          ],
          marksSnapshot: { positive: 4, negative: 1 },
        },
      ],
      passageSnapshots: [
        {
          passageId: passage._id,
          title: passage.title,
          contentSnapshot: {
            text: "Read carefully",
            assets: [
              {
                publicId: sharedPublicId,
                secureUrl: "https://res.cloudinary.com/demo/image/upload/shared.png",
                role: "QUESTION_IMAGE",
              },
            ],
          },
        },
      ],
    });

    await deletePassage(passage._id.toString(), { actorId: admin.user._id });

    expect(destroyMock).toHaveBeenCalledTimes(1);
    const destroyedArg = destroyMock.mock.calls[0][0];
    expect(destroyedArg).toContain(orphanPublicId);
    expect(destroyedArg).not.toContain(sharedPublicId);
  });
});
