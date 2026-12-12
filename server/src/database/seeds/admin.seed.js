import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { getSuperAdminBootstrapEmails } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { User } from "../../models/user.model.js";
import { ROLES, USER_STATUSES } from "../../constants/roles.constants.js";

/**
 * Idempotently bootstraps existing verified accounts listed in SUPER_ADMIN_EMAILS
 * (or legacy ADMIN_EMAILS) to SUPER_ADMIN. Never downgrades any user.
 */
export const bootstrapSuperAdmins = async (explicitEmails = []) => {
  const emails = [
    ...new Set([
      ...getSuperAdminBootstrapEmails(),
      ...explicitEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean),
    ]),
  ];

  if (emails.length === 0) {
    return { promoted: 0, emails: [] };
  }

  const res = await User.updateMany(
    {
      email: { $in: emails },
      isEmailVerified: true,
      role: { $ne: ROLES.SUPER_ADMIN },
    },
    {
      $set: {
        role: ROLES.SUPER_ADMIN,
        status: USER_STATUSES.ACTIVE,
        roleChangedAt: new Date(),
      },
    }
  );

  return { promoted: res.modifiedCount || 0, emails };
};

const parseCliArgs = () => {
  const args = process.argv.slice(2);
  const out = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--email" && args[i + 1]) out.email = args[i + 1];
    if (args[i] === "--password" && args[i + 1]) out.password = args[i + 1];
    if (args[i] === "--name" && args[i + 1]) out.fullName = args[i + 1];
    if (args[i] === "--username" && args[i + 1]) out.username = args[i + 1];
  }
  return out;
};

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  try {
    await connectDatabase();
    const { email, password, fullName, username } = parseCliArgs();

    if (email) {
      const normalized = email.trim().toLowerCase();
      const existing = await User.findOne({ email: normalized });
      if (existing) {
        existing.role = ROLES.SUPER_ADMIN;
        existing.isEmailVerified = true;
        existing.status = USER_STATUSES.ACTIVE;
        existing.roleChangedAt = new Date();
        await existing.save();
        logger.info({ email: normalized }, "Promoted existing user to SUPER_ADMIN");
      } else if (password) {
        await User.create({
          fullName: fullName || "Qurix Super Admin",
          username: (username || normalized.split("@")[0]).replace(/[^a-z0-9_]/gi, "_").toLowerCase(),
          email: normalized,
          passwordHash: password,
          role: ROLES.SUPER_ADMIN,
          isEmailVerified: true,
          status: USER_STATUSES.ACTIVE,
        });
        logger.info({ email: normalized }, "Created new SUPER_ADMIN user");
      } else {
        throw new Error(
          `User ${normalized} does not exist yet. Provide --password <min8chars> to create it.`
        );
      }
    } else {
      const result = await bootstrapSuperAdmins();
      logger.info(result, "Bootstrap SUPER_ADMIN check completed");
    }
  } catch (err) {
    logger.error({ err }, "seed:admin failed");
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
