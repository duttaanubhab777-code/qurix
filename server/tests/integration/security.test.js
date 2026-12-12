import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { mockCloudinary } from "../helpers/cloudinary.mock.js";
import { AppSetting } from "../../src/models/app-setting.model.js";
import { UploadAsset } from "../../src/models/upload.model.js";
import { Question } from "../../src/models/question.model.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  DIFFICULTY_LEVELS,
  LANGUAGES,
} from "../../src/constants/question.constants.js";

describe("Phase 1 — Security Controls (CORS, CSRF, Asset Guard, Maintenance, Registration)", () => {
  beforeAll(async () => {
    await connectTestDb();
  }, 30000);

  afterAll(async () => {
    await disconnectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  it("A10: Untrusted Origin returns 403 (not 500) on CORS and CSRF checks", async () => {
    const corsRes = await apiRequest()
      .get("/api/v1/health")
      .set("Origin", "https://evil-attacker.example");
    expect(corsRes.status).toBe(403);

    const student = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "csrf_student@qurix.test",
    });

    const csrfCrossSite = await apiRequest()
      .patch("/api/v1/users/profile")
      .set("Cookie", student.cookieHeader)
      .set("Sec-Fetch-Site", "cross-site")
      .send({ fullName: "CSRF Attempt" });
    expect(csrfCrossSite.status).toBe(403);

    const allowedOriginRes = await apiRequest()
      .patch("/api/v1/users/profile")
      .set("Cookie", student.cookieHeader)
      .set("Origin", "http://localhost:5173")
      .send({ fullName: "Legit Update" });
    expect(allowedOriginRes.status).toBe(200);
  });

  it("A5: DELETE /uploads/asset enforces prefix, reference check, and uploader ownership", async () => {
    const cloudinaryMock = mockCloudinary();
    try {
      const teacher1 = await createAuthenticatedUser({
        role: ROLES.TEACHER,
        email: "asset_t1@qurix.test",
      });
      const teacher2 = await createAuthenticatedUser({
        role: ROLES.TEACHER,
        email: "asset_t2@qurix.test",
      });
      const admin = await createAuthenticatedUser({
        role: ROLES.ADMIN,
        email: "asset_admin@qurix.test",
      });

      // 1. Referenced asset -> 409
      const refPublicId = "qurix/question-assets/referenced-img-1";
      await Question.create({
        domain: QUESTION_DOMAINS.NON_ACADEMIC,
        categorySlug: "science",
        type: QUESTION_TYPES.SINGLE_CORRECT,
        difficulty: DIFFICULTY_LEVELS.EASY,
        language: LANGUAGES.EN,
        status: QUESTION_STATUSES.DRAFT,
        content: {
          text: "Question using diagram",
          assets: [{ publicId: refPublicId, url: "https://example.com/1.png", secureUrl: "https://example.com/1.png", kind: "IMAGE" }],
        },
        options: [
          { key: "A", content: { text: "A", assets: [] } },
          { key: "B", content: { text: "B", assets: [] } },
        ],
        answer: { correctOptions: ["A"] },
        createdBy: teacher1.user._id,
      });

      const refDel = await apiRequest()
        .delete("/api/v1/uploads/asset")
        .set("Cookie", admin.cookieHeader)
        .send({ publicId: refPublicId });
      expect(refDel.status).toBe(409);

      // 2. Unreferenced asset uploaded by teacher1: teacher2 -> 403, teacher1 -> 200
      const ownedPublicId = "qurix/question-assets/owned-img-2";
      await UploadAsset.create({
        uploadedBy: teacher1.user._id,
        publicId: ownedPublicId,
        url: "https://example.com/2.png",
        secureUrl: "https://example.com/2.png",
      });

      const otherDel = await apiRequest()
        .delete("/api/v1/uploads/asset")
        .set("Cookie", teacher2.cookieHeader)
        .send({ publicId: ownedPublicId });
      expect(otherDel.status).toBe(403);

      const ownerDel = await apiRequest()
        .delete("/api/v1/uploads/asset")
        .set("Cookie", teacher1.cookieHeader)
        .send({ publicId: ownedPublicId });
      expect(ownerDel.status).toBe(200);
      expect(ownerDel.body.success).toBe(true);
    } finally {
      cloudinaryMock.restore();
    }
  });

  it("Maintenance mode blocks students/teachers with 503 while ADMIN/SUPER_ADMIN and /health bypass", async () => {
    const student = await createAuthenticatedUser({
      role: ROLES.STUDENT,
      email: "maint_student@qurix.test",
    });
    const admin = await createAuthenticatedUser({
      role: ROLES.ADMIN,
      email: "maint_admin@qurix.test",
    });

    await AppSetting.create({
      singletonKey: "platform",
      maintenanceMode: true,
      maintenanceMessage: "Scheduled upgrade in progress.",
    });

    const studentRes = await apiRequest()
      .get("/api/v1/users/profile")
      .set("Cookie", student.cookieHeader);
    expect(studentRes.status).toBe(503);
    expect(studentRes.body.code).toBe("MAINTENANCE_MODE");

    const adminRes = await apiRequest()
      .get("/api/v1/admin/overview")
      .set("Cookie", admin.cookieHeader);
    expect(adminRes.status).toBe(200);

    const healthRes = await apiRequest().get("/api/v1/health");
    expect(healthRes.status).toBe(200);
  });

  it("registrationOpen=false blocks new OTP registrations with 403", async () => {
    await AppSetting.create({ singletonKey: "platform", registrationOpen: false });

    const res = await apiRequest().post("/api/v1/auth/otp/register/start").send({
      fullName: "Blocked User",
      username: "blocked_user",
      email: "blocked@qurix.test",
      password: "Password123!",
    });
    expect(res.status).toBe(403);
  });
});
