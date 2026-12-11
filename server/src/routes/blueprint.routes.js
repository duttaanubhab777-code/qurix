import { Router } from "express";
import * as blueprintController from "../controllers/blueprint.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  createBlueprintSchema,
  updateBlueprintSchema,
  listBlueprintsSchema,
  blueprintIdParamSchema,
  updateBlueprintStatusSchema,
} from "../validators/blueprint.validator.js";

const router = Router();
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.get("/", optionalAuth, validate(listBlueprintsSchema), blueprintController.listBlueprints);
router.get("/:id", optionalAuth, validate(blueprintIdParamSchema), blueprintController.getBlueprintById);

router.post("/", ...adminOnly, validate(createBlueprintSchema), blueprintController.createBlueprint);
router.patch("/:id", ...adminOnly, validate(updateBlueprintSchema), blueprintController.updateBlueprint);
router.patch(
  "/:id/status",
  ...adminOnly,
  validate(updateBlueprintStatusSchema),
  blueprintController.updateBlueprintStatus
);
router.delete("/:id", ...adminOnly, validate(blueprintIdParamSchema), blueprintController.deleteBlueprint);

export default router;
