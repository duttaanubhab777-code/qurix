import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import mongoose from "mongoose";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { filterUnreferencedPublicIds } from "../../src/services/cloudinary.service.js";
import { assertCanDeleteQuestionAsset } from "../../src/services/upload.service.js";
import { Test } from "../../src/models/test.model.js";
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

describe("Bug #15: Preserve Cloudinary assets still referenced by Test snapshots", () => {
  it("keeps questionSnapshot and passageSnapshot assets out of unreferenced list and blocks direct deletion", async () => {
    const admin = await User.create({
      fullName: "Admin",
      username: `adm_snap_${Date.now()}`,
      email: `adm_snap_${Date.now()}@qurix.test`,
      passwordHash: "hash",
      role: ROLES.SUPER_ADMIN,
      isEmailVerified: true,
    });

    const qAssetId = "qurix/question-assets/snap_q_img";
    const pAssetId = "qurix/question-assets/snap_p_img";
    const orphanAssetId = "qurix/question-assets/orphan_img";

    await Test.create({
      title: "Archived Mock Test",
      domain: "ACADEMIC",
      creationMode: "MANUAL",
      testKind: "CURATED_PAPER",
      language: "EN",
      durationSeconds: 1800,
      totalMarks: 4,
      isPublic: true,
      createdBy: admin._id,
      sections: [{ key: "SEC1", title: "Physics", order: 0 }],
      passageSnapshots: [
        {
          passageId: new mongoose.Types.ObjectId(),
          title: "Passage 1",
          contentSnapshot: {
            text: "Read passage",
            assets: [
              {
                publicId: pAssetId,
                secureUrl: `https://res.cloudinary.com/demo/image/upload/${pAssetId}.png`,
              },
            ],
          },
        },
      ],
      questionSnapshots: [
        {
          position: 1,
          sectionKey: "SEC1",
          questionId: new mongoose.Types.ObjectId(),
          type: "SINGLE_CORRECT",
          difficulty: "MEDIUM",
          contentSnapshot: {
            text: "See diagram",
            assets: [
              {
                publicId: qAssetId,
                secureUrl: `https://res.cloudinary.com/demo/image/upload/${qAssetId}.png`,
              },
            ],
          },
          optionsSnapshot: [
            { key: "A", content: { text: "1", assets: [] } },
            { key: "B", content: { text: "2", assets: [] } },
          ],
          marksSnapshot: { positive: 4, negative: 1, partial: false, strategy: "EXACT_MATCH" },
        },
      ],
    });

    const unreferenced = await filterUnreferencedPublicIds([
      qAssetId,
      pAssetId,
      orphanAssetId,
    ]);
    expect(unreferenced).toEqual([orphanAssetId]);

    await expect(
      assertCanDeleteQuestionAsset(qAssetId, {
        id: admin._id.toString(),
        role: ROLES.SUPER_ADMIN,
      })
    ).rejects.toThrow(/referenced|snapshot|test/i);

    await expect(
      assertCanDeleteQuestionAsset(pAssetId, {
        id: admin._id.toString(),
        role: ROLES.SUPER_ADMIN,
      })
    ).rejects.toThrow(/referenced|snapshot|test/i);
  });
});
