import { AuditLog } from "../models/audit-log.model.js";
import { logger } from "../config/logger.js";

/**
 * Writes an Audit Log v2 entry to MongoDB without crashing the main request on failure.
 */
export const recordAuditLog = async ({
  actorId,
  actorRole = null,
  targetUserId = null,
  action,
  resourceType,
  resourceId = null,
  requestId = "",
  ipAddress = "",
  before = null,
  after = null,
  metadata = {},
}) => {
  if (!actorId || !action || !resourceType) return null;

  try {
    return await AuditLog.create({
      actorId,
      actorRole: actorRole || null,
      targetUserId: targetUserId ?? null,
      action: String(action).trim().toUpperCase(),
      resourceType: String(resourceType).trim(),
      resourceId: resourceId ?? null,
      requestId: requestId || "",
      ipAddress: ipAddress || "",
      before: before ?? null,
      after: after ?? null,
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

export const extractAuditContext = (req) => ({
  actorId: req.user?.id || req.user?._id || null,
  actorRole: req.user?.role || null,
  requestId: req.id || "",
  ipAddress: req.ip || req.socket?.remoteAddress || "",
});
