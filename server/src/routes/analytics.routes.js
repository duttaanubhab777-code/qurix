import { Router } from "express";
import * as analyticsController from "../controllers/analytics.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import { leaderboardQuerySchema } from "../validators/analytics.validator.js";

const router = Router();

router.get(
  "/leaderboards",
  optionalAuth,
  validate(leaderboardQuerySchema),
  analyticsController.getLeaderboard
);
router.get("/overview", requireAuth, analyticsController.getStudentOverview);
router.get(
  "/tests/:testId",
  requireAuth,
  requirePermission(PERMISSIONS.ADMIN_OVERVIEW, PERMISSIONS.QUESTION_CREATE),
  analyticsController.getTestAnalytics
);

export default router;
