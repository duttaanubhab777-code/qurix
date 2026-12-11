import { Router } from "express";
import * as attemptController from "../controllers/attempt.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  startAttemptSchema,
  saveResponseSchema,
  proctoringEventSchema,
  attemptIdParamSchema,
  gradeManualResponsesSchema,
  listPendingGradingSchema,
} from "../validators/attempt.validator.js";

const router = Router();
const reviewerRoles = [
  requireAuth,
  requireRole(ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN),
];

router.get(
  "/pending-grading",
  ...reviewerRoles,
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
  validate(saveResponseSchema),
  attemptController.saveResponse
);
router.post(
  "/:id/proctoring",
  requireAuth,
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
  ...reviewerRoles,
  validate(gradeManualResponsesSchema),
  attemptController.gradeManualResponses
);

export default router;
