import { z } from "zod";
import { ROLES } from "../constants/roles.constants.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import { objectIdSchema } from "../validators/common.validator.js";
import * as adminService from "../services/admin.service.js";

export const updateUserRoleSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({
    role: z.enum([ROLES.STUDENT, ROLES.REVIEWER, ROLES.ADMIN]),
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
