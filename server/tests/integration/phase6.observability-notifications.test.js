import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { apiRequest } from "../helpers/app.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { clearTestDb, connectTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { ROLES } from "../../src/constants/roles.constants.js";
import { Notification } from "../../src/models/notification.model.js";
import { Subject } from "../../src/models/subject.model.js";
import { Chapter } from "../../src/models/chapter.model.js";
import { AcademicQuestion } from "../../src/models/question.model.js";
import { Test } from "../../src/models/test.model.js";
import { Result } from "../../src/models/result.model.js";

describe("Phase 6 — Observability, Notifications, CSV Exports, Revisions & Test Analytics", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("GET /api/v1/health returns DB ping latency, version, memoryMb, and requestId", async () => {
    const res = await apiRequest().get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ok");
    expect(res.body.data.dbPingOk).toBe(true);
    expect(typeof res.body.data.dbPingMs).toBe("number");
    expect(typeof res.body.data.version).toBe("string");
    expect(typeof res.body.data.memoryMb?.rss).toBe("number");
    expect(res.body.data.requestId).toBeTruthy();
  });

  it("Error responses include requestId for traceability", async () => {
    const res = await apiRequest().get("/api/v1/does-not-exist-route");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.requestId).toBeTruthy();
  });

  it("In-app notifications are created on admin role change and support list / markRead / markAllRead", async () => {
    const superAdmin = await createAuthenticatedUser({ role: ROLES.SUPER_ADMIN });
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    // Super admin promotes student -> triggers ACCOUNT_ACTION notification
    const roleRes = await apiRequest()
      .patch(`/api/v1/admin/users/${student.user._id}/role`)
      .set("Cookie", superAdmin.cookieHeader)
      .send({ role: ROLES.TEACHER });
    expect(roleRes.status).toBe(200);

    // Also create a second notification directly
    await Notification.create({
      userId: student.user._id,
      type: "SYSTEM",
      title: "Welcome to Teacher Studio",
      body: "You can now draft questions.",
    });

    // Re-issue token since role change bumped tokenVersion
    const freshToken = (
      await createAuthenticatedUser({
        role: ROLES.STUDENT,
        email: "extra_notif@qurix.test",
        username: "extra_notif",
      })
    );
    expect(freshToken.user).toBeTruthy();

    // Verify stored notifications directly and via fresh session on the promoted user
    const promoted = await (await import("../../src/models/user.model.js")).User.findById(
      student.user._id
    );
    const freshAccess = promoted.generateAccessToken();
    const freshCookie = `accessToken=${freshAccess}`;

    const listRes = await apiRequest()
      .get("/api/v1/notifications")
      .set("Cookie", freshCookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.unreadCount).toBe(2);
    expect(listRes.body.data.notifications.length).toBe(2);

    const firstId = listRes.body.data.notifications[0]._id;
    const readOne = await apiRequest()
      .patch(`/api/v1/notifications/${firstId}/read`)
      .set("Cookie", freshCookie);
    expect(readOne.status).toBe(200);
    expect(readOne.body.data.unreadCount).toBe(1);

    const readAll = await apiRequest()
      .patch("/api/v1/notifications/read-all")
      .set("Cookie", freshCookie);
    expect(readAll.status).toBe(200);
    expect(readAll.body.data.unreadCount).toBe(0);
  });

  it("Admin CSV exports for users & results work and neutralize CSV formula injection", async () => {
    const admin = await createAuthenticatedUser({ role: ROLES.ADMIN });
    await createAuthenticatedUser({
      role: ROLES.STUDENT,
      fullName: "=CMD('calc')",
      username: "csv_student",
      email: "csv_student@qurix.test",
    });

    const usersCsvRes = await apiRequest()
      .get("/api/v1/admin/users?format=csv")
      .set("Cookie", admin.cookieHeader);
    expect(usersCsvRes.status).toBe(200);
    expect(usersCsvRes.headers["content-type"]).toContain("text/csv");
    expect(usersCsvRes.text).toContain("fullName,username,email");
    // Formula cell must be prefixed with single quote
    expect(usersCsvRes.text).toContain("\"'=CMD('calc')\"");

    const resultsCsvRes = await apiRequest()
      .get("/api/v1/admin/results/export")
      .set("Cookie", admin.cookieHeader);
    expect(resultsCsvRes.status).toBe(200);
    expect(resultsCsvRes.headers["content-type"]).toContain("text/csv");
    expect(resultsCsvRes.text).toContain("resultId,testTitle,mode");
  });

  it("Question edits record revision history accessible via GET /api/v1/questions/:id/revisions", async () => {
    const admin = await createAuthenticatedUser({ role: ROLES.SUPER_ADMIN });
    const subject = await Subject.create({ name: "Physics", slug: "physics", code: "PHY" });
    const chapter = await Chapter.create({
      subjectId: subject._id,
      title: "Kinematics",
      slug: "kinematics",
    });

    const q = await AcademicQuestion.create({
      type: "SINGLE_CORRECT",
      subjectId: subject._id,
      chapterId: chapter._id,
      difficulty: "EASY",
      language: "EN",
      status: "DRAFT",
      content: { text: "Initial velocity question text v1" },
      options: [
        { key: "A", content: { text: "10 m/s" } },
        { key: "B", content: { text: "20 m/s" } },
      ],
      answer: { correctOptions: ["A"] },
      createdBy: admin.user._id,
    });

    const updateRes = await apiRequest()
      .patch(`/api/v1/questions/${q._id}`)
      .set("Cookie", admin.cookieHeader)
      .send({
        content: { text: "Updated velocity question text v2" },
        difficulty: "MEDIUM",
      });
    expect(updateRes.status).toBe(200);

    const revRes = await apiRequest()
      .get(`/api/v1/questions/${q._id}/revisions`)
      .set("Cookie", admin.cookieHeader);
    expect(revRes.status).toBe(200);
    expect(revRes.body.data.revisions.length).toBe(1);
    expect(revRes.body.data.revisions[0].text).toContain("Initial velocity question text v1");
    expect(revRes.body.data.currentText).toContain("Updated velocity question text v2");
  });

  it("GET /api/v1/analytics/tests/:testId returns aggregated test metrics for teachers/admins", async () => {
    const teacher = await createAuthenticatedUser({ role: ROLES.TEACHER });
    const student = await createAuthenticatedUser({ role: ROLES.STUDENT });

    const test = await Test.create({
      title: "Phase 6 Mock Test",
      mode: "PRACTICE",
      durationSeconds: 600,
      totalQuestions: 1,
      totalMarks: 8,
      createdBy: teacher.user._id,
      questionSnapshots: [
        {
          questionId: teacher.user._id,
          sectionKey: "A",
          position: 1,
          type: "SINGLE_CORRECT",
          difficulty: "EASY",
          contentSnapshot: { text: "Sample Q1" },
          optionsSnapshot: [
            { key: "A", content: { text: "1" } },
            { key: "B", content: { text: "2" } },
          ],
          marksSnapshot: { positive: 8, negative: 0 },
        },
      ],
    });

    await Result.create({
      attemptId: test._id,
      testId: test._id,
      userId: student.user._id,
      domain: "ACADEMIC",
      obtainedMarks: 6,
      totalMarks: 8,
      percentage: 75,
      accuracy: 80,
      correctCount: 1,
      wrongCount: 1,
      unattemptedCount: 0,
      questionResults: [],
    });

    const res = await apiRequest()
      .get(`/api/v1/analytics/tests/${test._id}`)
      .set("Cookie", teacher.cookieHeader);
    expect(res.status).toBe(200);
    expect(res.body.data.totalAttempts).toBe(1);
    expect(res.body.data.avgScore).toBe(6);
    expect(res.body.data.avgPercentage).toBe(75);
  });
});
