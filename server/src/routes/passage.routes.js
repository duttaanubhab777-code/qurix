import { Router } from "express";
import * as passageController from "../controllers/passage.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  createPassageSchema,
  updatePassageSchema,
  listPassagesSchema,
  getPassageSchema,
  passageIdParamSchema,
} from "../validators/passage.validator.js";

const router = Router();
const editorRoles = [
  requireAuth,
  requireRole(ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN),
];
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.get("/", optionalAuth, validate(listPassagesSchema), passageController.listPassages);
router.get("/:id", optionalAuth, validate(getPassageSchema), passageController.getPassageById);

router.post("/", ...editorRoles, validate(createPassageSchema), passageController.createPassage);
router.patch("/:id", ...editorRoles, validate(updatePassageSchema), passageController.updatePassage);
router.delete("/:id", ...adminOnly, validate(passageIdParamSchema), passageController.deletePassage);

export default router;
