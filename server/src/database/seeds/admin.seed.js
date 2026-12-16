import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import {
  getSuperAdminBootstrapEmails,
  isSuperAdminBootstrapEmail,
} from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { User } from "../../models/user.model.js";
import { revokeAllUserSessions } from "../../services/auth.service.js";
import { ROLES, USER_STATUSES } from "../../constants/roles.constants.js";

/**
 * Idempotently synchronizes SUPER_ADMIN accounts strictly with SUPER_ADMIN_EMAILS:
 * - Promotes verified accounts in SUPER_ADMIN_EMAILS to SUPER_ADMIN.
 * - Demotes any other SUPER_ADMIN (or unverified account) to ADMIN and revokes their sessions.
 * - If SUPER_ADMIN_EMAILS is empty, demotes nobody and logs a warning.
 */
export const bootstrapSuperAdmins = async () => {
  const emails = getSuperAdminBootstrapEmails();

  if (emails.length === 0) {
    const warning =
      "SUPER_ADMIN_EMAILS is empty; skipping SUPER_ADMIN sync and demoting nobody.";
    logger.warn(warning);
    return { promoted: 0, demoted: 0, emails: [], warning };
  }

  const now = new Date();
  const promoteRes = await User.updateMany(
    {
      email: { $in: emails },
      isEmailVerified: true,
      role: { $ne: ROLES.SUPER_ADMIN },
    },
    {
      $set: {
        role: ROLES.SUPER_ADMIN,
        status: USER_STATUSES.ACTIVE,
        roleChangedAt: now,
      },
    }
  );

  const verifiedBootstrapCount = await User.countDocuments({
    email: { $in: emails },
    isEmailVerified: true,
  });

  if (verifiedBootstrapCount === 0) {
    const warning =
      "No email in SUPER_ADMIN_EMAILS belongs to a verified user; skipping demotion to avoid locking out all super admins.";
    logger.warn({ emails }, warning);
    return { promoted: promoteRes.modifiedCount || 0, demoted: 0, emails, warning };
  }

  const staleSuperAdmins = await User.find({
    role: ROLES.SUPER_ADMIN,
    $or: [{ email: { $nin: emails } }, { isEmailVerified: { $ne: true } }],
  });

  let demoted = 0;
  for (const user of staleSuperAdmins) {
    user.role = ROLES.ADMIN;
    user.roleChangedAt = now;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await revokeAllUserSessions(user._id);
    demoted += 1;
  }

  return { promoted: promoteRes.modifiedCount || 0, demoted, emails };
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
      if (!isSuperAdminBootstrapEmail(normalized)) {
        throw new Error(
          `Refused: ${normalized} is not listed in SUPER_ADMIN_EMAILS. Add it to SUPER_ADMIN_EMAILS in .env first.`
        );
      }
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
