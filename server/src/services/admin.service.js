import { User } from "../models/user.model.js";
import { AuthSession } from "../models/auth.model.js";
import { Question } from "../models/question.model.js";
import { Test } from "../models/test.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import { AuditLog } from "../models/audit-log.model.js";
import { AppSetting, getAppSettings } from "../models/app-setting.model.js";
import { ROLES, USER_STATUSES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { canManageUser } from "../utils/rbac.js";
import { isSuperAdminBootstrapEmail } from "../config/env.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { recordAuditLog } from "../utils/audit.js";
import { notifyUser } from "./notification.service.js";
import { revokeAllUserSessions } from "./auth.service.js";
import { invalidateSettingsCache } from "../middleware/maintenance.middleware.js";

const ensureNotLastSuperAdmin = async (target) => {
  if (normalizeRole(target.role) !== ROLES.SUPER_ADMIN) return;
  const activeSuperAdmins = await User.countDocuments({
    role: ROLES.SUPER_ADMIN,
    status: USER_STATUSES.ACTIVE,
    _id: { $ne: target._id },
  });
  if (activeSuperAdmins === 0) {
    throw ApiError.conflict(
      "Cannot demote or suspend the last active Super Admin account"
    );
  }
};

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
    pendingReviews,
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
    Question.countDocuments({ status: "PENDING_REVIEW" }),
  ]);

  return {
    stats: {
      pendingReviews,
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

export const getAdminStats = async () => {
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const overview = await getAdminOverview();

  const dailyGroup = (dateField = "createdAt") => [
    { $match: { [dateField]: { $gte: fourteenDaysAgo } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: `$${dateField}`, timezone: "Asia/Kolkata" } },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ];

  const [signupsSeries, attemptsSeries, questionsSeries, suspendedUsers] =
    await Promise.all([
      User.aggregate(dailyGroup("createdAt")),
      TestAttempt.aggregate(dailyGroup("createdAt")),
      Question.aggregate(dailyGroup("createdAt")),
      User.countDocuments({ status: USER_STATUSES.SUSPENDED }),
    ]);

  // Always 14 IST days, oldest first: days with no activity count as 0.
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const days = Array.from({ length: 14 }, (_, i) =>
    new Date(Date.now() + IST_OFFSET_MS - (13 - i) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const fill = (rows) => {
    const byDay = new Map(rows.map((d) => [d._id, d.count]));
    return days.map((date) => ({ date, count: byDay.get(date) || 0 }));
  };

  return {
    kpis: {
      ...overview.stats,
      suspendedUsers,
    },
    series: {
      signups: fill(signupsSeries),
      attempts: fill(attemptsSeries),
      questions: fill(questionsSeries),
    },
  };
};

export const getReviewStats = async () => {
  const byTeacher = await Question.aggregate([
    { $match: { status: "PENDING_REVIEW" } },
    {
      $group: {
        _id: "$createdBy",
        pendingCount: { $sum: 1 },
        oldestPendingAt: { $min: "$createdAt" },
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        pipeline: [{ $project: { fullName: 1, username: 1, role: 1 } }],
        as: "teacher",
      },
    },
    {
      $project: {
        teacherId: "$_id",
        pendingCount: 1,
        oldestPendingAt: 1,
        teacher: { $arrayElemAt: ["$teacher", 0] },
      },
    },
    { $sort: { pendingCount: -1 } },
  ]);

  const totalPending = byTeacher.reduce((acc, row) => acc + row.pendingCount, 0);
  return { totalPending, byTeacher };
};

export const listAdminUsers = async (query = {}, actor = null) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 25 });
  const filter = {};

  // ADMIN sees only students and teachers; SUPER_ADMIN sees everyone (§4.2)
  const actorRole = actor ? normalizeRole(actor.role) : ROLES.SUPER_ADMIN;
  if (actorRole === ROLES.ADMIN) {
    filter.role = { $in: [ROLES.STUDENT, ROLES.TEACHER, ROLES.REVIEWER] };
  }

  if (query.search?.trim()) {
    const rx = new RegExp(
      query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );
    filter.$or = [{ fullName: rx }, { username: rx }, { email: rx }];
  }
  if (query.role) {
    const requested = normalizeRole(query.role);
    if (actorRole === ROLES.ADMIN && ![ROLES.STUDENT, ROLES.TEACHER].includes(requested)) {
      return { users: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
    }
    filter.role =
      requested === ROLES.TEACHER
        ? { $in: [ROLES.TEACHER, ROLES.REVIEWER] }
        : requested;
  }
  if (query.status) filter.status = query.status;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(
        "fullName username email role status isEmailVerified assignedSubjectIds lastLoginAt gamification createdAt"
      )
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map((u) => ({
      ...u,
      role: normalizeRole(u.role),
      isProtectedSuperAdmin: isSuperAdminBootstrapEmail(u.email),
    })),
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

export const getAdminUserDetail = async (targetUserId, actor) => {
  const target = await User.findById(targetUserId)
    .select("+loginHistory")
    .populate("assignedSubjectIds", "name code slug")
    .lean();

  if (!target) throw ApiError.notFound("User not found");

  const actorRole = normalizeRole(actor?.role);
  const targetRole = normalizeRole(target.role);
  if (
    actorRole === ROLES.ADMIN &&
    ![ROLES.STUDENT, ROLES.TEACHER].includes(targetRole) &&
    String(actor.id) !== String(target._id)
  ) {
    throw ApiError.forbidden("Admins can only inspect student and teacher accounts");
  }

  const [sessions, attemptsCount, questionsCount, resultsCount] = await Promise.all([
    AuthSession.find({
      userId: target._id,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    })
      .select("platform ipAddress userAgent lastUsedAt createdAt expiresAt")
      .sort({ lastUsedAt: -1 })
      .lean(),
    TestAttempt.countDocuments({ userId: target._id }),
    Question.countDocuments({ createdBy: target._id }),
    Result.countDocuments({ userId: target._id }),
  ]);

  return {
    user: {
      ...target,
      id: target._id.toString(),
      role: targetRole,
      isProtectedSuperAdmin: isSuperAdminBootstrapEmail(target.email),
    },
    sessions,
    counts: { attemptsCount, questionsCount, resultsCount },
  };
};

export const updateUserRole = async (targetUserId, nextRoleRaw, actor, auditCtx = {}) => {
  const target = await User.findById(targetUserId);
  if (!target) throw ApiError.notFound("User not found");

  const nextRole = normalizeRole(nextRoleRaw);
  if (nextRole === ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden(
      "Super Admin role can only be assigned via SUPER_ADMIN_EMAILS environment variable"
    );
  }
  const check = canManageUser(actor, target, { nextRole });
  if (!check.allowed) {
    throw ApiError.forbidden(check.reason);
  }

  if (normalizeRole(target.role) === ROLES.SUPER_ADMIN && nextRole !== ROLES.SUPER_ADMIN) {
    await ensureNotLastSuperAdmin(target);
  }

  const prevRole = normalizeRole(target.role);
  target.role = nextRole;
  target.roleChangedAt = new Date();
  target.tokenVersion = (target.tokenVersion || 0) + 1;
  await target.save();

  await revokeAllUserSessions(target._id);

  await recordAuditLog({
    ...auditCtx,
    targetUserId: target._id,
    action: "USER_ROLE_UPDATED",
    resourceType: "User",
    resourceId: target._id,
    before: { role: prevRole },
    after: { role: nextRole },
    metadata: { previousRole: prevRole, newRole: nextRole },
  });

  await notifyUser({
    userId: target._id,
    type: "ACCOUNT_ACTION",
    title: "Your account role was updated",
    body: `Your role changed from ${prevRole} to ${nextRole}. Please sign in again if prompted.`,
    link: "/profile",
    meta: { previousRole: prevRole, newRole: nextRole },
  });

  return {
    _id: target._id,
    id: target._id.toString(),
    fullName: target.fullName,
    username: target.username,
    email: target.email,
    role: normalizeRole(target.role),
    status: target.status,
  };
};

export const updateUserStatus = async (targetUserId, nextStatus, actor, auditCtx = {}) => {
  const target = await User.findById(targetUserId);
  if (!target) throw ApiError.notFound("User not found");

  const check = canManageUser(actor, target, { nextStatus });
  if (!check.allowed) {
    throw ApiError.forbidden(check.reason);
  }

  if (nextStatus !== USER_STATUSES.ACTIVE) {
    await ensureNotLastSuperAdmin(target);
  }

  const prevStatus = target.status;
  target.status = nextStatus;
  if (nextStatus !== USER_STATUSES.ACTIVE) {
    target.tokenVersion = (target.tokenVersion || 0) + 1;
  }
  await target.save();

  if (nextStatus !== USER_STATUSES.ACTIVE) {
    await revokeAllUserSessions(target._id);
  }

  await recordAuditLog({
    ...auditCtx,
    targetUserId: target._id,
    action: "USER_STATUS_UPDATED",
    resourceType: "User",
    resourceId: target._id,
    before: { status: prevStatus },
    after: { status: nextStatus },
    metadata: { previousStatus: prevStatus, newStatus: nextStatus },
  });

  await notifyUser({
    userId: target._id,
    type: "ACCOUNT_ACTION",
    title: `Account status changed to ${nextStatus}`,
    body: `An administrator updated your account status from ${prevStatus} to ${nextStatus}.`,
    link: "/profile",
    meta: { previousStatus: prevStatus, newStatus: nextStatus },
  });

  return {
    _id: target._id,
    id: target._id.toString(),
    fullName: target.fullName,
    username: target.username,
    email: target.email,
    role: normalizeRole(target.role),
    status: target.status,
  };
};

export const updateAdminUser = async (targetUserId, payload, actor, auditCtx = {}) => {
  const target = await User.findById(targetUserId);
  if (!target) throw ApiError.notFound("User not found");

  const check = canManageUser(actor, target);
  if (!check.allowed) {
    throw ApiError.forbidden(check.reason);
  }

  const before = {
    fullName: target.fullName,
    assignedSubjectIds: (target.assignedSubjectIds || []).map(String),
  };

  if (payload.fullName !== undefined) target.fullName = payload.fullName;
  if (payload.assignedSubjectIds !== undefined) {
    target.assignedSubjectIds = payload.assignedSubjectIds;
  }
  await target.save();

  const after = {
    fullName: target.fullName,
    assignedSubjectIds: (target.assignedSubjectIds || []).map(String),
  };

  await recordAuditLog({
    ...auditCtx,
    targetUserId: target._id,
    action: "USER_UPDATED_BY_ADMIN",
    resourceType: "User",
    resourceId: target._id,
    before,
    after,
  });

  return {
    id: target._id.toString(),
    fullName: target.fullName,
    username: target.username,
    email: target.email,
    role: normalizeRole(target.role),
    status: target.status,
    assignedSubjectIds: after.assignedSubjectIds,
  };
};

export const revokeAdminUserSessions = async (targetUserId, actor, auditCtx = {}) => {
  const target = await User.findById(targetUserId).select("_id role username email").lean();
  if (!target) throw ApiError.notFound("User not found");

  const check = canManageUser(actor, target);
  if (!check.allowed) {
    throw ApiError.forbidden(check.reason);
  }

  await revokeAllUserSessions(target._id);

  await recordAuditLog({
    ...auditCtx,
    targetUserId: target._id,
    action: "USER_SESSIONS_REVOKED",
    resourceType: "User",
    resourceId: target._id,
    metadata: { username: target.username },
  });

  await notifyUser({
    userId: target._id,
    type: "ACCOUNT_ACTION",
    title: "Active sessions were signed out",
    body: "An administrator revoked your active sessions for security.",
    link: "/profile",
  });

  return { revoked: true, userId: target._id.toString() };
};

export const listAuditLogs = async (query = {}, actor = null) => {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 30, maxLimit: 200 });
  const filter = {};

  const actorRole = actor ? normalizeRole(actor.role) : ROLES.SUPER_ADMIN;
  if (actorRole === ROLES.TEACHER) {
    filter.actorId = actor.id;
  } else if (query.actorId) {
    filter.actorId = query.actorId;
  }

  if (query.action) filter.action = String(query.action).trim().toUpperCase();
  if (query.resourceType) filter.resourceType = String(query.resourceType).trim();
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }
  if (query.q?.trim()) {
    const rx = new RegExp(
      query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i"
    );
    filter.$or = [{ action: rx }, { resourceType: rx }, { requestId: rx }];
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate("actorId", "fullName username role email")
      .populate("targetUserId", "fullName username role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    logs,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

const escapeCsvCell = (v) => {
  let str = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

export const formatAuditLogsCsv = (logs = []) => {
  const esc = escapeCsvCell;
  const header = [
    "createdAt",
    "action",
    "actorUsername",
    "actorRole",
    "resourceType",
    "resourceId",
    "ipAddress",
    "requestId",
  ].join(",");

  const rows = logs.map((l) =>
    [
      l.createdAt ? new Date(l.createdAt).toISOString() : "",
      l.action,
      l.actorId?.username || l.actorId || "",
      l.actorRole || l.actorId?.role || "",
      l.resourceType,
      l.resourceId || "",
      l.ipAddress || "",
      l.requestId || "",
    ]
      .map(esc)
      .join(",")
  );

  return [header, ...rows].join("\n");
};

export const formatUsersCsv = (users = []) => {
  const header = [
    "id",
    "fullName",
    "username",
    "email",
    "role",
    "status",
    "totalPoints",
    "testsAttempted",
    "createdAt",
  ].join(",");

  const rows = users.map((u) =>
    [
      u.id || u._id || "",
      u.fullName || "",
      u.username || "",
      u.email || "",
      normalizeRole(u.role),
      u.status || "",
      u.stats?.totalPoints ?? 0,
      u.stats?.testsAttempted ?? 0,
      u.createdAt ? new Date(u.createdAt).toISOString() : "",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return [header, ...rows].join("\n");
};

export const exportResultsCsv = async (query = {}) => {
  const limit = Math.min(Math.max(Number(query.limit) || 500, 1), 2000);
  const filter = {};
  if (query.testId) filter.testId = query.testId;

  const results = await Result.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("userId", "fullName username email")
    .populate("testId", "title mode")
    .lean();

  const header = [
    "resultId",
    "testTitle",
    "mode",
    "studentName",
    "studentUsername",
    "studentEmail",
    "obtainedMarks",
    "maxMarks",
    "percentage",
    "accuracy",
    "submittedAt",
  ].join(",");

  const rows = results.map((r) =>
    [
      r._id?.toString() || "",
      r.testId?.title || r.testSnapshot?.title || "",
      r.testId?.mode || r.testSnapshot?.mode || "",
      r.userId?.fullName || "",
      r.userId?.username || "",
      r.userId?.email || "",
      r.obtainedMarks ?? 0,
      r.totalMarks ?? r.maxMarks ?? 0,
      r.percentage ?? 0,
      r.accuracy ?? 0,
      r.createdAt ? new Date(r.createdAt).toISOString() : "",
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  return [header, ...rows].join("\n");
};

export const getPlatformSettings = async () => getAppSettings();

export const updatePlatformSettings = async (payload, auditCtx = {}) => {
  const before = await getAppSettings();
  const allowedKeys = [
    "registrationOpen",
    "maintenanceMode",
    "maintenanceMessage",
    "requireReviewForTeachers",
    "allowSelfApprove",
    "hideLeaderboardNames",
  ];
  const updates = {};
  for (const key of allowedKeys) {
    if (payload[key] !== undefined) updates[key] = payload[key];
  }
  updates.updatedBy = auditCtx.actorId || null;

  await AppSetting.findOneAndUpdate(
    { singletonKey: "platform" },
    { $set: updates },
    { upsert: true, returnDocument: "after", runValidators: true }
  );

  invalidateSettingsCache();
  const after = await getAppSettings();

  await recordAuditLog({
    ...auditCtx,
    action: "PLATFORM_SETTINGS_UPDATED",
    resourceType: "AppSetting",
    before,
    after,
  });

  return after;
};
