import { ROLES } from "../constants/roles.constants.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as passageService from "../services/passage.service.js";

const isPrivilegedUser = (user) =>
  Boolean(
    user &&
      [ROLES.TEACHER, ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(
        user.role
      )
  );

export const listPassages = async (req, res) => {
  const { items, meta } = await passageService.listPassages(req.validated.query);
  return ApiResponse.send(
    res,
    200,
    "Passages fetched successfully",
    { passages: items },
    meta
  );
};

export const getPassageById = async (req, res) => {
  const passage = await passageService.getPassageById(req.validated.params.id, {
    includeQuestions: req.validated.query.includeQuestions,
    includeAnswer: req.validated.query.includeAnswer,
    isPrivileged: isPrivilegedUser(req.user),
  });
  return ApiResponse.send(res, 200, "Passage fetched successfully", { passage });
};

export const createPassage = async (req, res) => {
  const passage = await passageService.createPassage(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Passage created successfully", { passage });
};

export const updatePassage = async (req, res) => {
  const passage = await passageService.updatePassage(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Passage updated successfully", { passage });
};

export const deletePassage = async (req, res) => {
  const result = await passageService.deletePassage(
    req.validated.params.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Passage deleted successfully", result);
};
