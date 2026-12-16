import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { User } from "../../src/models/user.model.js";
import { AuthSession } from "../../src/models/auth.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { bootstrapSuperAdmins } from "../../src/database/seeds/admin.seed.js";
import { isSuperAdminBootstrapEmail } from "../../src/config/env.js";

describe("Phase 1 Bug #7 — Super Admin strictly controlled by SUPER_ADMIN_EMAILS env", () => {
  const originalSuperAdminEmails = process.env.SUPER_ADMIN_EMAILS;
  const originalAdminEmails = process.env.ADMIN_EMAILS;

  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterEach(() => {
    if (originalSuperAdminEmails === undefined) delete process.env.SUPER_ADMIN_EMAILS;
    else process.env.SUPER_ADMIN_EMAILS = originalSuperAdminEmails;
    if (originalAdminEmails === undefined) delete process.env.ADMIN_EMAILS;
    else process.env.ADMIN_EMAILS = originalAdminEmails;
  });

  it("blocks SUPER_ADMIN from promoting another user to SUPER_ADMIN via API", async () => {
    const sa = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "admin@qurix.test",
    });
    const other = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "other_admin@qurix.test",
    });

    const res = await apiRequest()
      .patch(`/api/v1/admin/users/${other.user._id}/role`)
      .set("Cookie", sa.cookieHeader)
      .send({ role: ROLES.SUPER_ADMIN });

    expect(res.status).toBe(403);
    const reloaded = await User.findById(other.user._id).lean();
    expect(reloaded.role).toBe(ROLES.ADMIN);
  });

  it("at startup, demotes non-env SUPER_ADMINs to ADMIN and revokes their sessions", async () => {
    process.env.SUPER_ADMIN_EMAILS = "root@qurix.test";

    const envUser = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "root@qurix.test",
    });
    const staleSa = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "removed_sa@qurix.test",
    });

    const result = await bootstrapSuperAdmins();
    expect(result.promoted).toBe(1);
    expect(result.demoted).toBe(1);

    const reloadedEnv = await User.findById(envUser.user._id).lean();
    const reloadedStale = await User.findById(staleSa.user._id).lean();
    expect(reloadedEnv.role).toBe(ROLES.SUPER_ADMIN);
    expect(reloadedStale.role).toBe(ROLES.ADMIN);
    expect(reloadedStale.tokenVersion).toBeGreaterThanOrEqual(1);

    const activeSessions = await AuthSession.countDocuments({
      userId: staleSa.user._id,
      isRevoked: false,
    });
    expect(activeSessions).toBe(0);
  });

  it("when SUPER_ADMIN_EMAILS is empty, demotes nobody and returns a warning", async () => {
    process.env.SUPER_ADMIN_EMAILS = "";
    const existingSa = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "existing_sa@qurix.test",
    });

    const result = await bootstrapSuperAdmins();
    expect(result.demoted).toBe(0);
    expect(result.warning).toBeTruthy();

    const reloaded = await User.findById(existingSa.user._id).lean();
    expect(reloaded.role).toBe(ROLES.SUPER_ADMIN);
  });

  it("does not treat legacy ADMIN_EMAILS as SUPER_ADMIN_EMAILS", () => {
    process.env.SUPER_ADMIN_EMAILS = "onlyroot@qurix.test";
    process.env.ADMIN_EMAILS = "legacy@qurix.test";

    expect(isSuperAdminBootstrapEmail("onlyroot@qurix.test")).toBe(true);
    expect(isSuperAdminBootstrapEmail("legacy@qurix.test")).toBe(false);
  });
});
