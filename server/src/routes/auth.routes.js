import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import * as otpController from "../controllers/otp.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  authRateLimiter,
  forgotPasswordRateLimiter,
  refreshRateLimiter,
} from "../middleware/rate-limit.middleware.js";
import {
  loginSchema,
  refreshTokenSchema,
} from "../validators/auth.validator.js";

const router = Router();

// Live username uniqueness check for registration form
router.get("/check-username", authController.checkUsername);

// Direct /register is intentionally removed (A2): registration requires verified OTP callback
router.post("/login", authRateLimiter, validate(loginSchema), authController.login);
router.post("/refresh", refreshRateLimiter, validate(refreshTokenSchema), authController.refresh);
router.post("/logout", authController.logout);
router.post("/logout-all", requireAuth, authController.logoutAll);
router.get("/sessions", requireAuth, authController.listSessions);
router.get("/me", requireAuth, authController.getMe);

// Email Sender Hosted Verify (Zero-Proxy Signed Redirect — 0 outbound HTTP calls)
router.post(
  "/otp/register/start",
  authRateLimiter,
  validate(otpController.startRegisterOtpSchema),
  otpController.startRegister
);
router.post(
  "/otp/forgot-password/start",
  forgotPasswordRateLimiter,
  validate(otpController.startForgotPasswordOtpSchema),
  otpController.startForgotPassword
);
router.get("/otp/callback", otpController.handleCallback);

export default router;
