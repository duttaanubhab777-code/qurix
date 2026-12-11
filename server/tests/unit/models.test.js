import { describe, it, expect } from "vitest";
import { User } from "../../src/models/user.model.js";
import { PendingAuth } from "../../src/models/pending-auth.model.js";

describe("Mongoose Schema Validation (Offline)", () => {
  it("normalizes Indian 10-digit phone numbers on User model", () => {
    const u = new User({
      fullName: "Anubhab Dutta",
      username: "anubhab",
      email: "anubhab@example.com",
      phone: "9876543210",
      passwordHash: "hashed_secret_value",
    });
    expect(u.phone).toBe("+919876543210");
    expect(u.validateSync()).toBeUndefined();
  });

  it("rejects invalid usernames containing spaces", () => {
    const u = new User({
      fullName: "Test User",
      username: "bad user!",
      email: "test@example.com",
      passwordHash: "hashed_secret_value",
    });
    const err = u.validateSync();
    expect(err?.errors?.username).toBeDefined();
  });

  it("validates PendingAuth TTL model for register and forgot_password", () => {
    const p = new PendingAuth({
      email: "student@example.com",
      purpose: "register",
      fullName: "Student One",
      username: "student_1",
      passwordHash: "bcrypt_hash",
    });
    expect(p.validateSync()).toBeUndefined();
    expect(p.expiresAt).toBeInstanceOf(Date);
  });
});
