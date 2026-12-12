import { z } from "zod";
import { ApiResponse } from "../utils/ApiResponse.js";
import { objectIdSchema } from "../validators/common.validator.js";
import * as notificationService from "../services/notification.service.js";

export const notificationIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const listNotifications = async (req, res) => {
  const { notifications, unreadCount, meta } =
    await notificationService.listUserNotifications(req.user.id, req.query);
  return ApiResponse.send(
    res,
    200,
    "Notifications fetched successfully",
    { notifications, unreadCount },
    meta
  );
};

export const markRead = async (req, res) => {
  const data = await notificationService.markNotificationRead(
    req.user.id,
    req.validated.params.id
  );
  return ApiResponse.send(res, 200, "Notification marked as read", data);
};

export const markAllRead = async (req, res) => {
  const data = await notificationService.markAllNotificationsRead(req.user.id);
  return ApiResponse.send(res, 200, "All notifications marked as read", data);
};
