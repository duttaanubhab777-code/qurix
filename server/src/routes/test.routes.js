import { Router } from "express";
import * as testController from "../controllers/test.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { testGenerateRateLimiter } from "../middleware/rate-limit.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import {
  generateAutoTestSchema,
  createManualTestSchema,
  listTestsSchema,
  testIdParamSchema,
} from "../validators/test.validator.js";

const router = Router();
const canCreateManual = [
  requireAuth,
  requirePermission(PERMISSIONS.TEST_CREATE_DRAFT, PERMISSIONS.TEST_MANAGE_ANY),
];

router.post(
  "/generate",
  requireAuth,
  testGenerateRateLimiter,
  validate(generateAutoTestSchema),
  testController.generateAutoTest
);
router.post(
  "/manual",
  ...canCreateManual,
  validate(createManualTestSchema),
  testController.createManualTest
);

router.get("/", optionalAuth, validate(listTestsSchema), testController.listTests);
router.get("/:id", optionalAuth, validate(testIdParamSchema), testController.getTestById);
router.delete("/:id", requireAuth, validate(testIdParamSchema), testController.deleteTest);

export default router;
