import { z } from "zod";
import { ROLES, ROLE_VALUES, USER_STATUS_VALUES, normalizeRole } from "../constants/roles.constants.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { extractAuditContext } from "../utils/audit.js";
import { objectIdSchema } from "../validators/common.validator.js";
import * as adminService from "../services/admin.service.js";
import { seedSubjectsAndChapters } from "../database/seeds/subjects.seed.js";
import { seedExamsAndBlueprints } from "../database/seeds/exam-blueprints.seed.js";

export const userIdParamSchema = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const updateUserRoleSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    role: z.enum(ROLE_VALUES),
  }),
});

export const updateUserStatusSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    status: z.enum(USER_STATUS_VALUES),
  }),
});

export const updateAdminUserSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      fullName: z.string().trim().min(2).max(80).optional(),
      assignedSubjectIds: z.array(objectIdSchema).max(50).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: "At least one field is required",
    }),
});

export const updateSettingsSchema = z.object({
  body: z
    .object({
      registrationOpen: z.boolean().optional(),
      maintenanceMode: z.boolean().optional(),
      maintenanceMessage: z.string().trim().min(1).max(300).optional(),
      requireReviewForTeachers: z.boolean().optional(),
      allowSelfApprove: z.boolean().optional(),
      hideLeaderboardNames: z.boolean().optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: "At least one setting field is required",
    }),
});

export const getOverview = async (_req, res) => {
  const data = await adminService.getAdminOverview();
  return ApiResponse.send(res, 200, "Admin overview fetched successfully", data);
};

export const getStats = async (_req, res) => {
  const data = await adminService.getAdminStats();
  return ApiResponse.send(res, 200, "Admin statistics fetched successfully", data);
};

export const getReviewStats = async (_req, res) => {
  const data = await adminService.getReviewStats();
  return ApiResponse.send(res, 200, "Review statistics fetched successfully", data);
};

export const listUsers = async (req, res) => {
  if (req.query.format === "csv") {
    const { users } = await adminService.listAdminUsers(
      { ...req.query, limit: 500, page: 1 },
      req.user
    );
    const csv = adminService.formatUsersCsv(users);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="qurix-users.csv"');
    return res.status(200).send(csv);
  }
  const { users, meta } = await adminService.listAdminUsers(req.query, req.user);
  return ApiResponse.send(res, 200, "Users fetched successfully", { users }, meta);
};

export const exportResultsCsv = async (req, res) => {
  const csv = await adminService.exportResultsCsv(req.query);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="qurix-results.csv"');
  return res.status(200).send(csv);
};

export const getUserDetail = async (req, res) => {
  const data = await adminService.getAdminUserDetail(req.validated.params.id, req.user);
  return ApiResponse.send(res, 200, "User detail fetched successfully", data);
};

export const updateUserRole = async (req, res) => {
  const user = await adminService.updateUserRole(
    req.validated.params.id,
    req.validated.body.role,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "User role updated successfully", { user });
};

export const updateUserStatus = async (req, res) => {
  const user = await adminService.updateUserStatus(
    req.validated.params.id,
    req.validated.body.status,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "User status updated successfully", { user });
};

export const updateUser = async (req, res) => {
  const user = await adminService.updateAdminUser(
    req.validated.params.id,
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "User updated successfully", { user });
};

export const revokeUserSessions = async (req, res) => {
  const result = await adminService.revokeAdminUserSessions(
    req.validated.params.id,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "User sessions revoked successfully", result);
};

export const listAuditLogs = async (req, res) => {
  if (req.query.format === "csv") {
    if (normalizeRole(req.user.role) !== ROLES.SUPER_ADMIN) {
      throw ApiError.forbidden("Only Super Admins can export audit logs as CSV");
    }
    const { logs } = await adminService.listAuditLogs(
      { ...req.query, limit: 200, page: 1 },
      req.user
    );
    const csv = adminService.formatAuditLogsCsv(logs);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="qurix-audit-logs.csv"');
    return res.status(200).send(csv);
  }

  const { logs, meta } = await adminService.listAuditLogs(req.query, req.user);
  return ApiResponse.send(res, 200, "Audit logs fetched successfully", { logs }, meta);
};

export const getSettings = async (_req, res) => {
  const settings = await adminService.getPlatformSettings();
  return ApiResponse.send(res, 200, "Platform settings fetched successfully", { settings });
};

export const updateSettings = async (req, res) => {
  const settings = await adminService.updatePlatformSettings(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Platform settings updated successfully", { settings });
};

export const seedOfficialSyllabus = async (_req, res) => {
  const subjectResult = await seedSubjectsAndChapters();
  const examResult = await seedExamsAndBlueprints();
  return ApiResponse.send(
    res,
    200,
    "Official JEE, NEET, WBJEE & Board syllabus synced successfully",
    {
      subjectsSeeded: subjectResult.subjectsSeeded,
      chaptersSeeded: subjectResult.chaptersSeeded,
      examsSeeded: examResult.examsSeeded,
      blueprintsSeeded: examResult.blueprintsSeeded,
    }
  );
};
