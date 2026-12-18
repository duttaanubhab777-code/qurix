import { Router } from "express";
import * as funArenaController from "../controllers/fun-arena.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { optionalAuth, requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  listFunArenasSchema,
  funArenaSlugParamSchema,
  funArenaIdParamSchema,
  createFunArenaSchema,
  updateFunArenaSchema,
  addSpotlightSchema,
  updateSpotlightSchema,
  deleteSpotlightSchema,
} from "../validators/fun-arena.validator.js";

const router = Router();
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.get(
  "/",
  optionalAuth,
  validate(listFunArenasSchema),
  funArenaController.listFunArenas
);
router.get(
  "/:slug",
  optionalAuth,
  validate(funArenaSlugParamSchema),
  funArenaController.getFunArenaBySlug
);

router.post(
  "/",
  ...adminOnly,
  validate(createFunArenaSchema),
  funArenaController.createFunArena
);
router.patch(
  "/:id",
  ...adminOnly,
  validate(updateFunArenaSchema),
  funArenaController.updateFunArena
);
router.delete(
  "/:id",
  ...adminOnly,
  validate(funArenaIdParamSchema),
  funArenaController.deleteFunArena
);

router.post(
  "/:id/spotlights",
  ...adminOnly,
  validate(addSpotlightSchema),
  funArenaController.addSpotlight
);
router.patch(
  "/:id/spotlights/:slug",
  ...adminOnly,
  validate(updateSpotlightSchema),
  funArenaController.updateSpotlight
);
router.delete(
  "/:id/spotlights/:slug",
  ...adminOnly,
  validate(deleteSpotlightSchema),
  funArenaController.deleteSpotlight
);

export default router;
