import { ROLES } from "../constants/roles.constants.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as blueprintService from "../services/blueprint.service.js";

const isPrivilegedUser = (user) =>
  Boolean(user && [ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(user.role));

export const listBlueprints = async (req, res) => {
  const { items, meta } = await blueprintService.listBlueprints(req.validated.query, {
    isPrivileged: isPrivilegedUser(req.user),
  });
  return ApiResponse.send(res, 200, "Blueprints fetched successfully", { blueprints: items }, meta);
};

export const getBlueprintById = async (req, res) => {
  const blueprint = await blueprintService.getBlueprintById(req.validated.params.id, {
    isPrivileged: isPrivilegedUser(req.user),
  });
  return ApiResponse.send(res, 200, "Blueprint fetched successfully", { blueprint });
};

export const createBlueprint = async (req, res) => {
  const blueprint = await blueprintService.createBlueprint(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Blueprint created successfully", { blueprint });
};

export const updateBlueprint = async (req, res) => {
  const blueprint = await blueprintService.updateBlueprint(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Blueprint updated successfully", { blueprint });
};

export const updateBlueprintStatus = async (req, res) => {
  const blueprint = await blueprintService.updateBlueprintStatus(
    req.validated.params.id,
    req.validated.body.status,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Blueprint status updated", { blueprint });
};

export const deleteBlueprint = async (req, res) => {
  const result = await blueprintService.deleteBlueprint(
    req.validated.params.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Blueprint deleted successfully", result);
};
