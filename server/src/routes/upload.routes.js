import { Router } from "express";
import * as uploadController from "../controllers/upload.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import {
  uploadImageMiddleware,
  uploadOcrMiddleware,
} from "../middleware/upload.middleware.js";
import {
  avatarUploadRateLimiter,
  ocrRateLimiter,
  uploadRateLimiter,
} from "../middleware/rate-limit.middleware.js";

const router = Router();

// Profile / registration avatar upload (max 5MB image, rate-limited, usable during registration & profile edit)
router.post(
  "/avatar",
  avatarUploadRateLimiter,
  uploadImageMiddleware,
  uploadController.uploadAvatar
);

// Live camera answer sheet photo upload (auto-deletes after 7 days; C6 per-attempt/question bounds)
router.post(
  "/answer-sheet",
  requireAuth,
  uploadRateLimiter,
  uploadImageMiddleware,
  uploadController.uploadAnswerSheet
);

// Question diagram / asset upload (prefix + ownership checked on replacePublicId)
router.post(
  "/question-asset",
  requireAuth,
  requirePermission(PERMISSIONS.ASSET_UPLOAD),
  uploadRateLimiter,
  uploadImageMiddleware,
  uploadController.uploadQuestionAsset
);

// Guarded Cloudinary asset deletion (A5)
router.delete(
  "/asset",
  requireAuth,
  requirePermission(PERMISSIONS.ASSET_DELETE_OWN, PERMISSIONS.ASSET_DELETE_ANY),
  uploadRateLimiter,
  uploadController.deleteUploadedAsset
);

// Synchronous Bulk PDF / Image OCR review pipeline (A9: strict 5/min/user rate limit)
router.post(
  "/ocr-parse",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_CREATE),
  ocrRateLimiter,
  uploadOcrMiddleware,
  uploadController.parseOcrDocument
);

// B6: Asynchronous OCR Job API (POST /uploads/ocr-jobs -> GET /uploads/ocr-jobs/:id)
router.post(
  "/ocr-jobs",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_CREATE),
  ocrRateLimiter,
  uploadOcrMiddleware,
  uploadController.createOcrJob
);

router.get(
  "/ocr-jobs/:id",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_CREATE),
  uploadController.getOcrJob
);

// Smart Paste: parse pasted question text into structured candidate(s)
router.post(
  "/parse-text",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_CREATE),
  uploadRateLimiter,
  uploadController.parsePastedText
);

// 7-day expired answer sheet cleanup endpoint
router.post(
  "/cleanup-expired",
  requireAuth,
  requirePermission(PERMISSIONS.ASSET_DELETE_ANY),
  uploadController.cleanupExpiredSheets
);

export default router;
