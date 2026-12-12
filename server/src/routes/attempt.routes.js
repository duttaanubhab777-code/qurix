import { Router } from "express";
import * as attemptController from "../controllers/attempt.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { attemptSaveRateLimiter } from "../middleware/rate-limit.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import {
  startAttemptSchema,
  saveResponseSchema,
  proctoringEventSchema,
  attemptIdParamSchema,
  gradeManualResponsesSchema,
  listPendingGradingSchema,
} from "../validators/attempt.validator.js";

const router = Router();
const canGrade = [requireAuth, requirePermission(PERMISSIONS.GRADING_PERFORM)];

router.get(
  "/pending-grading",
  ...canGrade,
  validate(listPendingGradingSchema),
  attemptController.listPendingManualGrading
);

router.post(
  "/start",
  requireAuth,
  validate(startAttemptSchema),
  attemptController.startAttempt
);
router.put(
  "/:id/responses",
  requireAuth,
  attemptSaveRateLimiter,
  validate(saveResponseSchema),
  attemptController.saveResponse
);
router.post(
  "/:id/proctoring",
  requireAuth,
  attemptSaveRateLimiter,
  validate(proctoringEventSchema),
  attemptController.recordProctoringEvent
);
router.post(
  "/:id/submit",
  requireAuth,
  validate(attemptIdParamSchema),
  attemptController.submitAttempt
);
router.patch(
  "/:id/grade",
  ...canGrade,
  validate(gradeManualResponsesSchema),
  attemptController.gradeManualResponses
);

export default router;
