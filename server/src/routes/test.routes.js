import { Router } from "express";
import * as testController from "../controllers/test.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  generateAutoTestSchema,
  createManualTestSchema,
  listTestsSchema,
  testIdParamSchema,
} from "../validators/test.validator.js";

const router = Router();
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.post(
  "/generate",
  requireAuth,
  validate(generateAutoTestSchema),
  testController.generateAutoTest
);
router.post(
  "/manual",
  ...adminOnly,
  validate(createManualTestSchema),
  testController.createManualTest
);

router.get("/", optionalAuth, validate(listTestsSchema), testController.listTests);
router.get("/:id", optionalAuth, validate(testIdParamSchema), testController.getTestById);
router.delete("/:id", requireAuth, validate(testIdParamSchema), testController.deleteTest);

export default router;
