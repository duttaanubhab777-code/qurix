import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import * as otpController from "../controllers/otp.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { authRateLimiter } from "../middleware/rate-limit.middleware.js";
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
} from "../validators/auth.validator.js";

const router = Router();

router.post("/register", authRateLimiter, validate(registerSchema), authController.register);
router.post("/login", authRateLimiter, validate(loginSchema), authController.login);
router.post("/refresh", authRateLimiter, validate(refreshTokenSchema), authController.refresh);
router.post("/logout", authController.logout);
router.get("/me", requireAuth, authController.getMe);

// Email Sender Zero-Proxy Hosted Verify OTP
router.post("/otp/send", authRateLimiter, validate(otpController.sendOtpSchema), otpController.sendOtp);
router.post("/otp/verify", authRateLimiter, validate(otpController.verifyOtpSchema), otpController.verifyOtp);

export default router;
