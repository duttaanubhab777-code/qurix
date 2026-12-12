import { Notification } from "../models/notification.model.js";
import { ApiError } from "../utils/ApiError.js";
import { logger } from "../config/logger.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";

/**
 * Non-blocking helper to emit an in-app notification.
 * Never throws so primary flows (review, grading, admin updates) cannot fail.
 */
export const notifyUser = async ({
  userId,
  type = "SYSTEM",
  title,
  body = "",
  link = "",
  meta = null,
}) => {
  if (!userId || !title) return null;
  try {
    return await Notification.create({
      userId,
      type,
      title: String(title).slice(0, 140),
      body: String(body || "").slice(0, 400),
      link: String(link || "").slice(0, 250),
      meta,
    });
  } catch (err) {
    logger.warn({ err, userId, type }, "Failed to persist in-app notification");
    return null;
  }
};

export const listUserNotifications = async (userId, query = {}) => {
  const { page, limit, skip } = parsePagination(query, 20, 50);
  const filter = { userId };
  if (query.unreadOnly === "true" || query.unreadOnly === true) {
    filter.readAt = null;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId, readAt: null }),
  ]);

  return {
    notifications,
    unreadCount,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const markNotificationRead = async (userId, notificationId) => {
  const updated = await Notification.findOneAndUpdate(
    { _id: notificationId, userId },
    { $set: { readAt: new Date() } },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw ApiError.notFound("Notification not found");
  }

  const unreadCount = await Notification.countDocuments({ userId, readAt: null });
  return { notification: updated, unreadCount };
};

export const markAllNotificationsRead = async (userId) => {
  const result = await Notification.updateMany(
    { userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return { modifiedCount: result.modifiedCount || 0, unreadCount: 0 };
};
