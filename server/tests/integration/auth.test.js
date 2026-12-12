import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { User } from "../../src/models/user.model.js";
import { AuthSession } from "../../src/models/auth.model.js";
import { PendingAuth } from "../../src/models/pending-auth.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";

describe("Phase 1 — Auth, Sessions, Rotation & Anti-Enumeration", () => {
  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("A2: Direct POST /api/v1/auth/register is removed and returns 404", async () => {
    const res = await apiRequest().post("/api/v1/auth/register").send({
      fullName: "Direct User",
      username: "direct_user",
      email: "direct@qurix.test",
      password: "Password123!",
    });
    expect(res.status).toBe(404);
  });

  it("Login returns permissions, preferences, and HttpOnly cookies; /me works", async () => {
    await User.create({
      fullName: "Alice Student",
      username: "alice_student",
      email: "alice@qurix.test",
      passwordHash: "Password123!",
      role: ROLES.STUDENT,
      isEmailVerified: true,
    });

    const loginRes = await apiRequest()
      .post("/api/v1/auth/login")
      .send({ identifier: "alice@qurix.test", password: "Password123!" });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe(ROLES.STUDENT);
    expect(Array.isArray(loginRes.body.data.user.permissions)).toBe(true);
    expect(loginRes.body.data.user.preferences).toMatchObject({
      theme: "system",
      language: "EN",
      motion: "auto",
    });

    const cookies = loginRes.headers["set-cookie"] || [];
    expect(cookies.some((c) => c.startsWith("accessToken=") && c.includes("HttpOnly"))).toBe(true);
    expect(cookies.some((c) => c.startsWith("refreshToken=") && c.includes("HttpOnly"))).toBe(true);

    const cookieHeader = cookies.map((c) => c.split(";")[0]).join("; ");
    const meRes = await apiRequest().get("/api/v1/auth/me").set("Cookie", cookieHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe("alice@qurix.test");
  });

  it("Refresh rotates session, sets grace window on old session, and rejects reuse after grace expires", async () => {
    const { cookieHeader } = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "rotate@qurix.test",
    });

    // First refresh rotates session
    const r1 = await apiRequest().post("/api/v1/auth/refresh").set("Cookie", cookieHeader);
    expect(r1.status).toBe(200);
    const newCookies = r1.headers["set-cookie"] || [];
    expect(newCookies.some((c) => c.startsWith("refreshToken="))).toBe(true);

    // Within 45s grace window, replaying old cookie succeeds (concurrent tab safety)
    const r2 = await apiRequest().post("/api/v1/auth/refresh").set("Cookie", cookieHeader);
    expect(r2.status).toBe(200);

    // Expire grace window on replaced session
    await AuthSession.updateMany(
      { replacedBySessionId: { $ne: null } },
      { $set: { graceUntil: new Date(Date.now() - 10_000) } }
    );

    // Replaying old cookie after grace expires must be rejected (401)
    const r3 = await apiRequest().post("/api/v1/auth/refresh").set("Cookie", cookieHeader);
    expect(r3.status).toBe(401);
  });

  it("GET /auth/sessions lists active sessions and POST /auth/logout-all revokes all & bumps tokenVersion", async () => {
    const { user, cookieHeader } = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "sessions@qurix.test",
    });

    const listRes = await apiRequest().get("/api/v1/auth/sessions").set("Cookie", cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.sessions.length).toBeGreaterThanOrEqual(1);

    const logoutAllRes = await apiRequest()
      .post("/api/v1/auth/logout-all")
      .set("Cookie", cookieHeader);
    expect(logoutAllRes.status).toBe(200);

    const freshUser = await User.findById(user._id).lean();
    expect(freshUser.tokenVersion).toBe(1);

    // Old access token must now be rejected with 401
    const meRes = await apiRequest().get("/api/v1/auth/me").set("Cookie", cookieHeader);
    expect(meRes.status).toBe(401);
  });

  it("PATCH /users/password revokes all sessions and invalidates existing access tokens", async () => {
    const { user, cookieHeader } = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "pwchange@qurix.test",
      password: "Password123!",
    });

    const changeRes = await apiRequest()
      .patch("/api/v1/users/change-password")
      .set("Cookie", cookieHeader)
      .send({ currentPassword: "Password123!", newPassword: "NewPassword456!" });
    expect(changeRes.status).toBe(200);

    const fresh = await User.findById(user._id).lean();
    expect(fresh.tokenVersion).toBe(1);

    const meRes = await apiRequest().get("/api/v1/auth/me").set("Cookie", cookieHeader);
    expect(meRes.status).toBe(401);
  });

  it("A8: Forgot-password returns generic 200 for unknown email and does not overwrite unexpired reset", async () => {
    // Unknown email -> generic 200 with no verifyUrl
    const unknownRes = await apiRequest()
      .post("/api/v1/auth/otp/forgot-password/start")
      .send({ email: "ghost@qurix.test", newPassword: "NewPassword123!" });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.data.verifyUrl).toBeNull();

    // Existing user -> creates pending reset and returns verifyUrl
    await User.create({
      fullName: "Real User",
      username: "real_user",
      email: "real@qurix.test",
      passwordHash: "Password123!",
      role: ROLES.STUDENT,
      isEmailVerified: true,
    });

    const firstRes = await apiRequest()
      .post("/api/v1/auth/otp/forgot-password/start")
      .send({ email: "real@qurix.test", newPassword: "FirstPassword123!" });
    expect(firstRes.status).toBe(200);
    expect(typeof firstRes.body.data.verifyUrl).toBe("string");

    const firstPending = await PendingAuth.findOne({
      email: "real@qurix.test",
      purpose: "forgot_password",
    }).lean();
    expect(firstPending).toBeTruthy();

    // Second request while unexpired must NOT overwrite the pending passwordHash
    const secondRes = await apiRequest()
      .post("/api/v1/auth/otp/forgot-password/start")
      .send({ email: "real@qurix.test", newPassword: "AttackerPassword999!" });
    expect(secondRes.status).toBe(200);

    const afterPending = await PendingAuth.findOne({
      email: "real@qurix.test",
      purpose: "forgot_password",
    }).lean();
    expect(afterPending.passwordHash).toBe(firstPending.passwordHash);
  });

  it("Rate limiter returns 429 when x-test-rate-limit: 1 header is active", async () => {
    const email = "ratelimit@qurix.test";
    for (let i = 0; i < 5; i += 1) {
      const res = await apiRequest()
        .post("/api/v1/auth/otp/forgot-password/start")
        .set("x-test-rate-limit", "1")
        .send({ email, newPassword: "Password123!" });
      expect(res.status).toBe(200);
    }

    const blocked = await apiRequest()
      .post("/api/v1/auth/otp/forgot-password/start")
      .set("x-test-rate-limit", "1")
      .send({ email, newPassword: "Password123!" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("RATE_LIMIT_EXCEEDED");
  });
});
