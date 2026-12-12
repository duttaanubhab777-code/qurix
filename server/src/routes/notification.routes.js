import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import * as notificationController from "../controllers/notification.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/", notificationController.listNotifications);
router.patch("/read-all", notificationController.markAllRead);
router.patch(
  "/:id/read",
  validate(notificationController.notificationIdParamSchema),
  notificationController.markRead
);

export default router;
