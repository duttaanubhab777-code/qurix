import { AuditLog } from "../models/audit-log.model.js";
import { logger } from "../config/logger.js";

/**
 * অ্যাডমিন বা সিস্টেম অ্যাকশনের অডিট লগ MongoDB-তে সেভ করে।
 * অডিট রাইট ফেইল করলেও মূল API রেসপন্স ক্র্যাশ করবে না।
 */
export const recordAuditLog = async ({
  actorId,
  action,
  resourceType,
  resourceId = null,
  ipAddress = "",
  metadata = {},
}) => {
  if (!actorId || !action || !resourceType) return null;

  try {
    return await AuditLog.create({
      actorId,
      action: String(action).trim().toUpperCase(),
      resourceType: String(resourceType).trim(),
      resourceId: resourceId ?? null,
      ipAddress: ipAddress || "",
      metadata: metadata || {},
    });
  } catch (err) {
    logger.warn(
      { err, actorId, action, resourceType, resourceId },
      "Failed to write audit log entry"
    );
    return null;
  }
};

/**
 * Express req অবজেক্ট থেকে actorId ও client IP নিয়ে অডিট কনটেক্সট বানায়।
 */
export const extractAuditContext = (req) => ({
  actorId: req.user?.id || req.user?._id || null,
  ipAddress: req.ip || req.socket?.remoteAddress || "",
});
