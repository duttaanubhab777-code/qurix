import { Router } from "express";
import * as adminController from "../controllers/admin.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { ROLES } from "../constants/roles.constants.js";

const router = Router();
const privileged = [ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN];

router.use(requireAuth);
router.get("/overview", requireRole(...privileged), adminController.getOverview);
router.get("/users", requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN), adminController.listUsers);
router.patch(
  "/users/:id/role",
  requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  validate(adminController.updateUserRoleSchema),
  adminController.updateUserRole
);
router.patch(
  "/users/:id/status",
  requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  validate(adminController.updateUserStatusSchema),
  adminController.updateUserStatus
);
router.post(
  "/seed-syllabus",
  requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN),
  adminController.seedOfficialSyllabus
);

export default router;
