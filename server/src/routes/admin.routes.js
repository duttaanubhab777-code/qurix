import { Router } from "express";
import * as adminController from "../controllers/admin.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";

const router = Router();

router.use(requireAuth);

router.get(
  "/overview",
  requirePermission(PERMISSIONS.ADMIN_OVERVIEW),
  adminController.getOverview
);
router.get(
  "/stats",
  requirePermission(PERMISSIONS.ADMIN_OVERVIEW),
  adminController.getStats
);
router.get(
  "/review-stats",
  requirePermission(PERMISSIONS.QUESTION_APPROVE),
  adminController.getReviewStats
);

router.get(
  "/users",
  requirePermission(PERMISSIONS.USER_LIST),
  adminController.listUsers
);
router.get(
  "/users/:id",
  requirePermission(PERMISSIONS.USER_LIST),
  validate(adminController.userIdParamSchema),
  adminController.getUserDetail
);
router.patch(
  "/users/:id",
  requirePermission(PERMISSIONS.USER_MANAGE_LOWER, PERMISSIONS.USER_MANAGE_ALL),
  validate(adminController.updateAdminUserSchema),
  adminController.updateUser
);
router.patch(
  "/users/:id/role",
  requirePermission(PERMISSIONS.USER_MANAGE_LOWER, PERMISSIONS.USER_MANAGE_ALL),
  validate(adminController.updateUserRoleSchema),
  adminController.updateUserRole
);
router.patch(
  "/users/:id/status",
  requirePermission(PERMISSIONS.USER_MANAGE_LOWER, PERMISSIONS.USER_MANAGE_ALL),
  validate(adminController.updateUserStatusSchema),
  adminController.updateUserStatus
);
router.post(
  "/users/:id/revoke-sessions",
  requirePermission(PERMISSIONS.USER_MANAGE_LOWER, PERMISSIONS.USER_MANAGE_ALL),
  validate(adminController.userIdParamSchema),
  adminController.revokeUserSessions
);

router.get(
  "/results/export",
  requirePermission(PERMISSIONS.ADMIN_OVERVIEW),
  adminController.exportResultsCsv
);
router.get(
  "/audit-logs",
  requirePermission(PERMISSIONS.AUDIT_VIEW_OWN, PERMISSIONS.AUDIT_VIEW_ALL),
  adminController.listAuditLogs
);

router.get(
  "/settings",
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  adminController.getSettings
);
router.put(
  "/settings",
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validate(adminController.updateSettingsSchema),
  adminController.updateSettings
);

router.post(
  "/seed-syllabus",
  requirePermission(PERMISSIONS.SYLLABUS_SYNC),
  adminController.seedOfficialSyllabus
);

export default router;
