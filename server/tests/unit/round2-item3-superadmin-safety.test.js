import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const mockUserUpdateMany = vi.fn();
const mockUserCountDocuments = vi.fn();
const mockUserFind = vi.fn();
const mockLoggerWarn = vi.fn();

vi.mock("../../src/config/env.js", () => ({
  getSuperAdminBootstrapEmails: () => ["typo@example.com"],
  isSuperAdminBootstrapEmail: () => false,
}));

vi.mock("../../src/config/logger.js", () => ({
  logger: {
    warn: (...args) => mockLoggerWarn(...args),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../src/models/user.model.js", () => ({
  User: {
    updateMany: (...args) => mockUserUpdateMany(...args),
    countDocuments: (...args) => mockUserCountDocuments(...args),
    find: (...args) => mockUserFind(...args),
  },
}));

vi.mock("../../src/services/auth.service.js", () => ({
  revokeAllUserSessions: vi.fn(),
}));

import { bootstrapSuperAdmins } from "../../src/database/seeds/admin.seed.js";

describe("Round 2 Item 3 — Super admin deployment safety", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserUpdateMany.mockResolvedValue({ modifiedCount: 0 });
    mockUserCountDocuments.mockResolvedValue(0);
  });

  it("render.yaml declares SUPER_ADMIN_EMAILS instead of ADMIN_EMAILS", () => {
    const renderYaml = fs.readFileSync(
      path.resolve(process.cwd(), "..", "render.yaml"),
      "utf-8"
    );
    expect(renderYaml).toContain("SUPER_ADMIN_EMAILS");
    expect(renderYaml).not.toMatch(/^\s*-\s*key:\s*ADMIN_EMAILS\b/m);
  });

  it("bootstrapSuperAdmins does NOT demote existing super admins when no listed email is a verified user", async () => {
    const existingSuperAdmin = {
      _id: "u-sa-1",
      email: "real-owner@example.com",
      role: "SUPER_ADMIN",
      save: vi.fn(),
    };
    mockUserFind.mockResolvedValue([existingSuperAdmin]);

    const res = await bootstrapSuperAdmins();

    expect(res.demoted).toBe(0);
    expect(existingSuperAdmin.save).not.toHaveBeenCalled();
    expect(mockLoggerWarn).toHaveBeenCalled();
  });
});
