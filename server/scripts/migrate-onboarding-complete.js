import { pathToFileURL } from "url";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { logger } from "../src/config/logger.js";
import { User } from "../src/models/user.model.js";
import { ROLES } from "../src/constants/roles.constants.js";

/**
 * Idempotent migration:
 * For existing STUDENT users that already have both non-empty classLevels and
 * non-empty targetExamIds, mark onboarding.completedAt = updatedAt (or now).
 * Users missing either remain onboarding.completedAt = null so they see
 * onboarding once on next login. Never deletes or overwrites completed users.
 */
export const migrateOnboardingComplete = async () => {
  const candidates = await User.find({
    role: ROLES.STUDENT,
    "onboarding.completedAt": null,
    "classLevels.0": { $exists: true },
    "targetExamIds.0": { $exists: true },
  })
    .select("_id updatedAt createdAt")
    .lean();

  if (!candidates.length) {
    return { matched: 0, updated: 0 };
  }

  const bulkOps = candidates.map((u) => ({
    updateOne: {
      filter: { _id: u._id, "onboarding.completedAt": null },
      update: {
        $set: {
          "onboarding.completedAt": u.updatedAt || u.createdAt || new Date(),
          "onboarding.version": 1,
        },
      },
    },
  }));

  const res = await User.bulkWrite(bulkOps, { ordered: false });
  return {
    matched: candidates.length,
    updated: res.modifiedCount ?? 0,
  };
};

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  (async () => {
    try {
      await connectDatabase();
      const result = await migrateOnboardingComplete();
      logger.info(result, "Onboarding migration completed");
    } catch (err) {
      logger.error({ err }, "Onboarding migration failed");
      process.exitCode = 1;
    } finally {
      await disconnectDatabase();
    }
  })();
}
