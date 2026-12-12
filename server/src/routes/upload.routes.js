import { Router } from "express";
import * as uploadController from "../controllers/upload.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import {
  uploadImageMiddleware,
  uploadOcrMiddleware,
} from "../middleware/upload.middleware.js";
import { ROLES } from "../constants/roles.constants.js";

const router = Router();
const privileged = [ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN];

// Live camera answer sheet photo upload (auto-deletes after 7 days)
router.post(
  "/answer-sheet",
  requireAuth,
  uploadImageMiddleware,
  uploadController.uploadAnswerSheet
);

// Question diagram / asset upload (supports Zero-Waste replacePublicId)
router.post(
  "/question-asset",
  requireAuth,
  requireRole(...privileged),
  uploadImageMiddleware,
  uploadController.uploadQuestionAsset
);

// Zero-Waste immediate Cloudinary deletion
router.delete(
  "/asset",
  requireAuth,
  requireRole(...privileged),
  uploadController.deleteUploadedAsset
);

// Bulk PDF / Image OCR review pipeline
router.post(
  "/ocr-parse",
  requireAuth,
  requireRole(...privileged),
  uploadOcrMiddleware,
  uploadController.parseOcrDocument
);

// Smart Paste: parse pasted question text into structured candidate(s)
router.post(
  "/parse-text",
  requireAuth,
  requireRole(...privileged),
  uploadController.parsePastedText
);

// 7-day expired answer sheet cleanup endpoint
router.post(
  "/cleanup-expired",
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  uploadController.cleanupExpiredSheets
);

export default router;
