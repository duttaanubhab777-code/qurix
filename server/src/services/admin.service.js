import { User } from "../models/user.model.js";
import { Question } from "../models/question.model.js";
import { Test } from "../models/test.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import { AuditLog } from "../models/audit-log.model.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { recordAuditLog } from "../utils/audit.js";

export const getAdminOverview = async () => {
  const [
    totalUsers,
    totalQuestions,
    approvedQuestions,
    draftQuestions,
    totalTests,
    totalAttempts,
    pendingManualGrading,
    recentLogs,
  ] = await Promise.all([
    User.countDocuments({}),
    Question.countDocuments({}),
    Question.countDocuments({ status: "APPROVED" }),
    Question.countDocuments({ status: { $in: ["DRAFT", "PENDING_REVIEW"] } }),
    Test.countDocuments({}),
    TestAttempt.countDocuments({}),
    Result.countDocuments({ pendingManualCount: { $gt: 0 } }),
    AuditLog.find({})
      .populate("actorId", "fullName username role")
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  return {
    stats: {
      totalUsers,
      totalQuestions,
      approvedQuestions,
      draftQuestions,
      totalTests,
      totalAttempts,
      pendingManualGrading,
    },
    recentLogs,
  };
};

export const listAdminUsers = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 25 });
  const filter = {};
  if (query.search?.trim()) {
    const rx = new RegExp(query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ fullName: rx }, { username: rx }, { email: rx }];
  }
  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("fullName username email role status isEmailVerified gamification createdAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const updateUserRole = async (targetUserId, role, auditCtx = {}) => {
  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { role } },
    { returnDocument: "after", runValidators: true }
  )
    .select("fullName username email role status")
    .lean();

  if (!user) throw ApiError.notFound("User not found");

  await recordAuditLog({
    ...auditCtx,
    action: "USER_ROLE_UPDATED",
    resourceType: "User",
    resourceId: user._id,
    metadata: { newRole: role },
  });

  return user;
};

export const updateUserStatus = async (targetUserId, status, auditCtx = {}) => {
  if (auditCtx.actorId && String(auditCtx.actorId) === String(targetUserId) && status !== "ACTIVE") {
    throw ApiError.badRequest("You cannot suspend or deactivate your own admin account");
  }

  const user = await User.findByIdAndUpdate(
    targetUserId,
    { $set: { status } },
    { returnDocument: "after", runValidators: true }
  )
    .select("fullName username email role status")
    .lean();

  if (!user) throw ApiError.notFound("User not found");

  await recordAuditLog({
    ...auditCtx,
    action: "USER_STATUS_UPDATED",
    resourceType: "User",
    resourceId: user._id,
    metadata: { newStatus: status },
  });

  return user;
};
