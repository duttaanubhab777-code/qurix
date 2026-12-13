import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import crypto from "node:crypto";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { User } from "../../src/models/user.model.js";
import { PendingAuth } from "../../src/models/pending-auth.model.js";
import { env } from "../../src/config/env.js";

describe("UI/Avatar & Username Enhancements", () => {
  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("GET /api/v1/auth/check-username returns available=true for unique dash/underscore username and false when taken or invalid", async () => {
    await createAuthenticatedUser({
      username: "taken-user_01",
      email: "taken01@qurix.test",
    });

    const uniqueRes = await apiRequest()
      .get("/api/v1/auth/check-username")
      .query({ username: "Fresh-User_99" });

    expect(uniqueRes.status).toBe(200);
    expect(uniqueRes.body.data.username).toBe("fresh-user_99");
    expect(uniqueRes.body.data.valid).toBe(true);
    expect(uniqueRes.body.data.available).toBe(true);

    const takenRes = await apiRequest()
      .get("/api/v1/auth/check-username")
      .query({ username: "TAKEN-USER_01" });

    expect(takenRes.status).toBe(200);
    expect(takenRes.body.data.valid).toBe(true);
    expect(takenRes.body.data.available).toBe(false);

    const invalidRes = await apiRequest()
      .get("/api/v1/auth/check-username")
      .query({ username: "ab" });

    expect(invalidRes.status).toBe(200);
    expect(invalidRes.body.data.valid).toBe(false);
    expect(invalidRes.body.data.available).toBe(false);
  });

  it("Registration OTP flow accepts dash in username and persists avatarUrl on created user", async () => {
    const avatarUrl = "https://res.cloudinary.com/demo/image/upload/v1/qurix/avatars/test.jpg";
    const startRes = await apiRequest()
      .post("/api/v1/auth/otp/register/start")
      .send({
        fullName: "Dash Avatar User",
        username: "Dash-User_07",
        email: "dashavatar@qurix.test",
        phone: "9876543210",
        avatarUrl,
        password: "StrongPassword@123",
      });

    expect(startRes.status).toBe(200);
    const pending = await PendingAuth.findOne({ email: "dashavatar@qurix.test" }).lean();
    expect(pending).toBeTruthy();
    expect(pending.username).toBe("dash-user_07");
    expect(pending.avatarUrl).toBe(avatarUrl);

    // Complete signed callback
    const token = "tok_avatar_123";
    const exp = Math.floor(Date.now() / 1000) + 300;
    const msg = `verified:${token}:dashavatar@qurix.test:register:${exp}`;
    const sig = crypto
      .createHmac("sha256", env.EMAIL_SENDER_OTP_KEY.trim())
      .update(msg)
      .digest("hex");

    const cbRes = await apiRequest().get("/api/v1/auth/otp/callback").query({
      token,
      email: "dashavatar@qurix.test",
      purpose: "register",
      exp,
      sig,
    });
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toContain("verified=register");

    const created = await User.findOne({ email: "dashavatar@qurix.test" }).lean();
    expect(created).toBeTruthy();
    expect(created.username).toBe("dash-user_07");
    expect(created.avatarUrl).toBe(avatarUrl);
  });

  it("PATCH /api/v1/users/profile updates and clears avatarUrl", async () => {
    const { accessToken, user } = await createAuthenticatedUser({
      username: "profile_av_01",
      email: "profileav01@qurix.test",
    });

    const newUrl = "https://res.cloudinary.com/demo/image/upload/v1/qurix/avatars/u1.png";
    const res1 = await apiRequest()
      .patch("/api/v1/users/profile")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ avatarUrl: newUrl });

    expect(res1.status).toBe(200);
    expect(res1.body.data.user.avatarUrl).toBe(newUrl);

    const res2 = await apiRequest()
      .patch("/api/v1/users/profile")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ avatarUrl: null });

    expect(res2.status).toBe(200);
    expect(res2.body.data.user.avatarUrl).toBeNull();

    const dbUser = await User.findById(user._id).lean();
    expect(dbUser.avatarUrl).toBeNull();
  });

  it("POST /api/v1/uploads/avatar rejects missing file and invalid mime types", async () => {
    const emptyRes = await apiRequest().post("/api/v1/uploads/avatar");
    expect(emptyRes.status).toBe(400);

    const badTypeRes = await apiRequest()
      .post("/api/v1/uploads/avatar")
      .attach("file", Buffer.from("not an image"), {
        filename: "note.txt",
        contentType: "text/plain",
      });
    expect(badTypeRes.status).toBe(400);
  });
});
