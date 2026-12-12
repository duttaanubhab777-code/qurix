import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { logger } from "../src/config/logger.js";
import { User } from "../src/models/user.model.js";
import { ROLES } from "../src/constants/roles.constants.js";

const run = async () => {
  try {
    await connectDatabase();
    const res = await User.collection.updateMany(
      { role: "REVIEWER" },
      { $set: { role: ROLES.TEACHER } }
    );
    logger.info(
      { matched: res.matchedCount, modified: res.modifiedCount },
      "Migrated REVIEWER users to TEACHER"
    );
  } catch (err) {
    logger.error({ err }, "Migration failed");
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

run();
