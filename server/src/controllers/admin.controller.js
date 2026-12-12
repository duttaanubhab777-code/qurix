import { z } from "zod";
import { ROLES, USER_STATUS_VALUES } from "../constants/roles.constants.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import { objectIdSchema } from "../validators/common.validator.js";
import * as adminService from "../services/admin.service.js";
import { seedSubjectsAndChapters } from "../database/seeds/subjects.seed.js";
import { seedExamsAndBlueprints } from "../database/seeds/exam-blueprints.seed.js";

export const updateUserRoleSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    role: z.enum([ROLES.STUDENT, ROLES.REVIEWER, ROLES.ADMIN]),
  }),
});

export const updateUserStatusSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    status: z.enum(USER_STATUS_VALUES),
  }),
});

export const getOverview = async (_req, res) => {
  const data = await adminService.getAdminOverview();
  return ApiResponse.send(res, 200, "Admin overview fetched successfully", data);
};

export const listUsers = async (req, res) => {
  const { users, meta } = await adminService.listAdminUsers(req.query);
  return ApiResponse.send(res, 200, "Users fetched successfully", { users }, meta);
};

export const updateUserRole = async (req, res) => {
  const user = await adminService.updateUserRole(
    req.validated.params.id,
    req.validated.body.role,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "User role updated successfully", { user });
};

export const updateUserStatus = async (req, res) => {
  const user = await adminService.updateUserStatus(
    req.validated.params.id,
    req.validated.body.status,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "User status updated successfully", { user });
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
