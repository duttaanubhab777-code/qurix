import crypto from "node:crypto";
import { describe, it, expect, vi, beforeAll } from "vitest";

describe("Email Sender Zero-Proxy Hosted Verify HMAC", () => {
  const TEST_KEY = "es_otp_unit_test_secret_key_123456";
  let otpService;

  beforeAll(async () => {
    vi.stubEnv("EMAIL_SENDER_OTP_KEY", TEST_KEY);
    vi.stubEnv("APP_DOMAIN", "qurix.onrender.com");
    vi.stubEnv("MONGODB_URI", "mongodb://localhost:27017/qurix_test");
    vi.stubEnv("JWT_ACCESS_SECRET", "1234567890123456_access");
    vi.stubEnv("JWT_REFRESH_SECRET", "1234567890123456_refresh");
    otpService = await import("../../src/services/otp.service.js");
  });

  it("builds a valid signed /session/start redirect URL without outbound HTTP", () => {
    const { verifyUrl, exp } = otpService.buildZeroProxyStartUrl({
      email: "Student@Example.com",
      purpose: "register",
      redirectUrl: "https://qurix.onrender.com/api/v1/auth/otp/callback",
    });
    const parsed = new URL(verifyUrl);
    expect(parsed.pathname).toContain("/session/start");
    expect(parsed.searchParams.get("domain")).toBe("qurix.onrender.com");
    expect(parsed.searchParams.get("email")).toBe("student@example.com");
    expect(parsed.searchParams.get("sig")).toHaveLength(64);
    expect(exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("verifies a valid callback HMAC and rejects tampered or expired callbacks", () => {
    const token = "es_tok_valid_123";
    const email = "student@example.com";
    const purpose = "register";
    const exp = String(Math.floor(Date.now() / 1000) + 300);
    const sig = crypto
      .createHmac("sha256", TEST_KEY)
      .update(`verified:${token}:${email}:${purpose}:${exp}`)
      .digest("hex");

    const ok = otpService.verifyZeroProxyCallback({ token, email, purpose, exp, sig });
    expect(ok.email).toBe(email);

    expect(() =>
      otpService.verifyZeroProxyCallback({
        token,
        email: "attacker@example.com",
        purpose,
        exp,
        sig,
      })
    ).toThrow();

    expect(() =>
      otpService.verifyZeroProxyCallback({
        token,
        email,
        purpose,
        exp: String(Math.floor(Date.now() / 1000) - 10),
        sig,
      })
    ).toThrow();
  });
});
