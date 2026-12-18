import { Router } from "express";
import * as userController from "../controllers/user.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  updateProfileSchema,
  changePasswordSchema,
} from "../validators/user.validator.js";

const router = Router();

router.use(requireAuth);
router.get("/profile", userController.getProfile);
router.patch("/profile", validate(updateProfileSchema), userController.updateProfile);
router.get("/me", userController.getProfile);
router.patch("/me", validate(updateProfileSchema), userController.updateProfile);
router.get("/me/recommendations", userController.getRecommendations);
router.patch(
  "/change-password",
  validate(changePasswordSchema),
  userController.changePassword
);

export default router;
