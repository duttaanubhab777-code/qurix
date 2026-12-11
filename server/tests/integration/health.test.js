import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../../src/app.js";

describe("API Health, Auth Guard & 404 Integration", () => {
  it("GET /api/v1/health returns structured status JSON", async () => {
    const res = await request(app).get("/api/v1/health");
    expect([200, 503]).toContain(res.status);
    expect(res.body.data).toHaveProperty("status");
    expect(res.body.data).toHaveProperty("database");
    expect(typeof res.body.data.uptimeSeconds).toBe("number");
  });

  it("GET /api/v1/users/profile blocks unauthenticated access with 401", async () => {
    const res = await request(app).get("/api/v1/users/profile");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("returns 404 JSON for unknown route", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});
