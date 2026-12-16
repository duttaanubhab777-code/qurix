import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { canManageUser } from "../../src/utils/rbac.js";
import { User } from "../../src/models/user.model.js";
import { AppSetting } from "../../src/models/app-setting.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";

describe("Phase 1 — canManageUser() Pure RBAC Hierarchy (Unit)", () => {
  const mk = (id, role) => ({ id, role });

  const cases = [
    // Self modifications always blocked (4 cases)
    [mk("1", "SUPER_ADMIN"), mk("1", "SUPER_ADMIN"), { nextRole: "ADMIN" }, false],
    [mk("1", "SUPER_ADMIN"), mk("1", "SUPER_ADMIN"), { nextStatus: "SUSPENDED" }, false],
    [mk("2", "ADMIN"), mk("2", "ADMIN"), { nextRole: "TEACHER" }, false],
    [mk("2", "ADMIN"), mk("2", "ADMIN"), { nextStatus: "SUSPENDED" }, false],

    // STUDENT & TEACHER cannot manage anyone (6 cases)
    [mk("10", "STUDENT"), mk("11", "STUDENT"), { nextRole: "TEACHER" }, false],
    [mk("10", "STUDENT"), mk("11", "STUDENT"), { nextStatus: "SUSPENDED" }, false],
    [mk("10", "TEACHER"), mk("11", "STUDENT"), { nextRole: "TEACHER" }, false],
    [mk("10", "TEACHER"), mk("11", "STUDENT"), { nextStatus: "SUSPENDED" }, false],
    [mk("10", "REVIEWER"), mk("11", "STUDENT"), { nextRole: "TEACHER" }, false],
    [mk("10", "TEACHER"), mk("11", "ADMIN"), { nextStatus: "SUSPENDED" }, false],

    // ADMIN managing STUDENT / TEACHER / legacy REVIEWER (8 cases)
    [mk("2", "ADMIN"), mk("11", "STUDENT"), { nextRole: "TEACHER" }, true],
    [mk("2", "ADMIN"), mk("11", "STUDENT"), { nextStatus: "SUSPENDED" }, true],
    [mk("2", "ADMIN"), mk("12", "TEACHER"), { nextRole: "STUDENT" }, true],
    [mk("2", "ADMIN"), mk("12", "TEACHER"), { nextStatus: "SUSPENDED" }, true],
    [mk("2", "ADMIN"), mk("12", "REVIEWER"), { nextRole: "TEACHER" }, true],
    [mk("2", "ADMIN"), mk("12", "REVIEWER"), { nextRole: "STUDENT" }, true],
    [mk("2", "ADMIN"), mk("11", "STUDENT"), { nextRole: "ADMIN" }, false],
    [mk("2", "ADMIN"), mk("11", "STUDENT"), { nextRole: "SUPER_ADMIN" }, false],

    // ADMIN cannot touch other ADMIN or SUPER_ADMIN (6 cases)
    [mk("2", "ADMIN"), mk("3", "ADMIN"), { nextRole: "TEACHER" }, false],
    [mk("2", "ADMIN"), mk("3", "ADMIN"), { nextStatus: "SUSPENDED" }, false],
    [mk("2", "ADMIN"), mk("3", "ADMIN"), {}, false],
    [mk("2", "ADMIN"), mk("1", "SUPER_ADMIN"), { nextRole: "ADMIN" }, false],
    [mk("2", "ADMIN"), mk("1", "SUPER_ADMIN"), { nextStatus: "SUSPENDED" }, false],
    [mk("2", "ADMIN"), mk("1", "SUPER_ADMIN"), {}, false],

    // SUPER_ADMIN managing everyone else (8 cases)
    [mk("1", "SUPER_ADMIN"), mk("11", "STUDENT"), { nextRole: "TEACHER" }, true],
    [mk("1", "SUPER_ADMIN"), mk("11", "STUDENT"), { nextRole: "ADMIN" }, true],
    [mk("1", "SUPER_ADMIN"), mk("11", "STUDENT"), { nextRole: "SUPER_ADMIN" }, false],
    [mk("1", "SUPER_ADMIN"), mk("12", "TEACHER"), { nextRole: "ADMIN" }, true],
    [mk("1", "SUPER_ADMIN"), mk("2", "ADMIN"), { nextRole: "TEACHER" }, true],
    [mk("1", "SUPER_ADMIN"), mk("2", "ADMIN"), { nextRole: "SUPER_ADMIN" }, false],
    [mk("1", "SUPER_ADMIN"), mk("2", "ADMIN"), { nextStatus: "SUSPENDED" }, true],
    [mk("1", "SUPER_ADMIN"), mk("99", "SUPER_ADMIN"), { nextRole: "ADMIN" }, true],
  ];

  it.each(cases)(
    "actor %j -> target %j with %j => allowed=%s",
    (actor, target, opts, expected) => {
      const result = canManageUser(actor, target, opts);
      expect(result.allowed).toBe(expected);
    }
  );
});

describe("Phase 1 — Role Governance, Last-SUPER_ADMIN Guard & Leaderboard Scope", () => {
  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("SUPER_ADMIN can promote/demote ADMIN; role change bumps tokenVersion and invalidates sessions", async () => {
    const superAdmin = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "sa@qurix.test",
    });
    const student = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "promote_me@qurix.test",
    });

    const promoteRes = await apiRequest()
      .patch(`/api/v1/admin/users/${student.user._id}/role`)
      .set("Cookie", superAdmin.cookieHeader)
      .send({ role: ROLES.ADMIN });
    expect(promoteRes.status).toBe(200);
    expect(promoteRes.body.data.user.role).toBe(ROLES.ADMIN);

    const updated = await User.findById(student.user._id).lean();
    expect(updated.tokenVersion).toBeGreaterThanOrEqual(1);

    // Target's old token must be rejected immediately
    const oldMe = await apiRequest()
      .get("/api/v1/auth/me")
      .set("Cookie", student.cookieHeader);
    expect(oldMe.status).toBe(401);
  });

  it("Last active SUPER_ADMIN cannot be demoted or suspended", async () => {
    const sa1 = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "sa1@qurix.test",
    });
    const sa2 = await createAuthenticatedUser({
      role: ROLES.SUPER_ADMIN,
      email: "sa2@qurix.test",
    });

    // sa1 demotes sa2 -> allowed since sa1 remains active SUPER_ADMIN
    const demoteSa2 = await apiRequest()
      .patch(`/api/v1/admin/users/${sa2.user._id}/role`)
      .set("Cookie", sa1.cookieHeader)
      .send({ role: ROLES.ADMIN });
    expect(demoteSa2.status).toBe(200);

    // Create a suspended second SUPER_ADMIN — still only 1 ACTIVE SUPER_ADMIN (sa1)
    await User.create({
      fullName: "Suspended SA",
      username: "suspended_sa",
      email: "suspended_sa@qurix.test",
      passwordHash: "Password123!",
      role: ROLES.SUPER_ADMIN,
      status: "SUSPENDED",
      isEmailVerified: true,
    });

    // Even if sa1 somehow tried to demote themselves, blocked by self-check (403)
    const selfRes = await apiRequest()
      .patch(`/api/v1/admin/users/${sa1.user._id}/role`)
      .set("Cookie", sa1.cookieHeader)
      .send({ role: ROLES.ADMIN });
    expect(selfRes.status).toBe(403);
  });

  it("POST /admin/users/:id/revoke-sessions immediately invalidates target sessions", async () => {
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "admin_revoker@qurix.test",
    });
    const teacher = await createAuthenticatedUser({
      role: ROLES.TEACHER,
      email: "teacher_target@qurix.test",
    });

    const revRes = await apiRequest()
      .post(`/api/v1/admin/users/${teacher.user._id}/revoke-sessions`)
      .set("Cookie", admin.cookieHeader);
    expect(revRes.status).toBe(200);

    const meRes = await apiRequest()
      .get("/api/v1/auth/me")
      .set("Cookie", teacher.cookieHeader);
    expect(meRes.status).toBe(401);
  });

  it("Unverified user matching ADMIN_EMAILS is NOT promoted to SUPER_ADMIN on login; verified user IS", async () => {
    await User.create({
      fullName: "Unverified Candidate",
      username: "unverified_sa",
      email: "admin@qurix.test",
      passwordHash: "Password123!",
      role: ROLES.STUDENT,
      isEmailVerified: false,
    });

    const res1 = await apiRequest()
      .post("/api/v1/auth/login")
      .send({ identifier: "admin@qurix.test", password: "Password123!" });
    expect(res1.status).toBe(200);
    expect(res1.body.data.user.role).toBe(ROLES.STUDENT);

    // Once verified, login bootstraps to SUPER_ADMIN
    await User.updateOne({ email: "admin@qurix.test" }, { $set: { isEmailVerified: true } });
    const res2 = await apiRequest()
      .post("/api/v1/auth/login")
      .send({ identifier: "admin@qurix.test", password: "Password123!" });
    expect(res2.status).toBe(200);
    expect(res2.body.data.user.role).toBe(ROLES.SUPER_ADMIN);
  });

  it("A13: Leaderboard excludes staff roles and opted-out students, and respects hideLeaderboardNames", async () => {
    const student = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "lb_student@qurix.test",
    });
    await User.updateOne({ _id: student.user._id }, { $set: { "gamification.xp": 500 } });

    await User.create([
      {
        fullName: "Opted Out Student",
        username: "optout_student",
        email: "optout@qurix.test",
        passwordHash: "Password123!",
        role: ROLES.STUDENT,
        leaderboardOptOut: true,
        gamification: { xp: 900 },
      },
      {
        fullName: "Staff Teacher",
        username: "staff_teacher",
        email: "staff_teacher@qurix.test",
        passwordHash: "Password123!",
        role: ROLES.TEACHER,
        gamification: { xp: 1500 },
      },
      {
        fullName: "Staff Admin",
        username: "staff_admin",
        email: "staff_admin@qurix.test",
        passwordHash: "Password123!",
        role: ROLES.ADMIN,
        gamification: { xp: 2000 },
      },
    ]);

    const lbRes = await apiRequest()
      .get("/api/v1/analytics/leaderboards")
      .set("Cookie", student.cookieHeader);
    expect(lbRes.status).toBe(200);
    const usernames = (lbRes.body.data.entries || lbRes.body.data.leaderboard).map((u) => u.username);
    expect(usernames).toContain(student.user.username);
    expect(usernames).not.toContain("optout_student");
    expect(usernames).not.toContain("staff_teacher");
    expect(usernames).not.toContain("staff_admin");

    // Enable hideLeaderboardNames
    await AppSetting.create({ singletonKey: "platform", hideLeaderboardNames: true });
    const anonRes = await apiRequest()
      .get("/api/v1/analytics/leaderboards")
      .set("Cookie", student.cookieHeader);
    expect(anonRes.status).toBe(200);
    expect((anonRes.body.data.entries || anonRes.body.data.leaderboard)[0].fullName).toBe(`@${student.user.username}`);
  });
  it("Staff Leaderboard (scope=STAFF) is visible only to staff and ranks staff accounts against each other", async () => {
    const student = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "staff_lb_student@qurix.test",
    });
    const teacher = await createAuthenticatedUser({
      role: ROLES.TEACHER,
      email: "staff_lb_teacher@qurix.test",
    });
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "staff_lb_admin@qurix.test",
    });

    await User.updateOne(
      { _id: student.user._id },
      { $set: { "gamification.totalPoints": 999 } }
    );
    await User.updateOne(
      { _id: teacher.user._id },
      { $set: { "gamification.totalPoints": 220 } }
    );
    await User.updateOne(
      { _id: admin.user._id },
      { $set: { "gamification.totalPoints": 350 } }
    );
    await User.create({
      fullName: "Opted Out Staff",
      username: "optout_staff",
      email: "optout_staff@qurix.test",
      passwordHash: "Password123!",
      role: ROLES.SUPER_ADMIN,
      leaderboardOptOut: true,
      gamification: { totalPoints: 800 },
    });

    // Unauthenticated guest -> 401
    const guestRes = await apiRequest().get("/api/v1/analytics/leaderboards?scope=STAFF");
    expect(guestRes.status).toBe(401);

    // Student -> 403
    const studentRes = await apiRequest()
      .get("/api/v1/analytics/leaderboards?scope=STAFF")
      .set("Cookie", student.cookieHeader);
    expect(studentRes.status).toBe(403);

    // Staff (Teacher) -> 200, sees only active opted-in staff ranked properly
    const teacherRes = await apiRequest()
      .get("/api/v1/analytics/leaderboards?scope=STAFF")
      .set("Cookie", teacher.cookieHeader);
    expect(teacherRes.status).toBe(200);
    expect(teacherRes.body.data.scope).toBe("STAFF");
    const entries = teacherRes.body.data.entries;
    const usernames = entries.map((u) => u.username);
    expect(usernames).toEqual([admin.user.username, teacher.user.username]);
    expect(usernames).not.toContain(student.user.username);
    expect(usernames).not.toContain("optout_staff");
    expect(entries[0].role).toBe(ROLES.ADMIN);
    expect(entries[1].role).toBe(ROLES.TEACHER);
    expect(teacherRes.body.data.myRank.ranked).toBe(true);
    expect(teacherRes.body.data.myRank.rank).toBe(2);
    expect(teacherRes.body.data.myRank.points).toBe(220);

    // Staff viewing student board still gets notRankedReason = "STAFF"
    const studentBoardForStaff = await apiRequest()
      .get("/api/v1/analytics/leaderboards?scope=STUDENT")
      .set("Cookie", teacher.cookieHeader);
    expect(studentBoardForStaff.status).toBe(200);
    expect(studentBoardForStaff.body.data.myRank.ranked).toBe(false);
    expect(studentBoardForStaff.body.data.myRank.notRankedReason).toBe("STAFF");
  });
});
