import { ApiResponse } from "../utils/ApiResponse.js";
import { ROLES } from "../constants/roles.constants.js";
import * as funArenaService from "../services/fun-arena.service.js";

const buildAuditCtx = (req) => ({
  actorId: req.user?.id,
  actorRole: req.user?.role,
  ipAddress: req.ip || "",
  userAgent: req.headers["user-agent"] || "",
  requestId: req.id || "",
});

const isPrivilegedRole = (role) =>
  role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN;

export const listFunArenas = async (req, res) => {
  const data = await funArenaService.listFunArenas(req.validated?.query || {}, {
    isPrivileged: isPrivilegedRole(req.user?.role),
  });
  return ApiResponse.send(res, 200, "Fun arenas fetched successfully", data);
};

export const getFunArenaBySlug = async (req, res) => {
  const arena = await funArenaService.getFunArenaBySlug(req.validated.params.slug, {
    isPrivileged: isPrivilegedRole(req.user?.role),
  });
  return ApiResponse.send(res, 200, "Fun arena fetched successfully", { arena });
};

export const createFunArena = async (req, res) => {
  const arena = await funArenaService.createFunArena(
    req.validated.body,
    buildAuditCtx(req)
  );
  return ApiResponse.send(res, 201, "Fun arena created successfully", { arena });
};

export const updateFunArena = async (req, res) => {
  const arena = await funArenaService.updateFunArena(
    req.validated.params.id,
    req.validated.body,
    buildAuditCtx(req)
  );
  return ApiResponse.send(res, 200, "Fun arena updated successfully", { arena });
};

export const deleteFunArena = async (req, res) => {
  const result = await funArenaService.deleteFunArena(
    req.validated.params.id,
    buildAuditCtx(req)
  );
  const msg = result.softDeleted
    ? "Fun arena deactivated because questions reference it"
    : "Fun arena deleted successfully";
  return ApiResponse.send(res, 200, msg, result);
};

export const addSpotlight = async (req, res) => {
  const arena = await funArenaService.addSpotlight(
    req.validated.params.id,
    req.validated.body,
    buildAuditCtx(req)
  );
  return ApiResponse.send(res, 201, "Spotlight added successfully", { arena });
};

export const updateSpotlight = async (req, res) => {
  const arena = await funArenaService.updateSpotlight(
    req.validated.params.id,
    req.validated.params.slug,
    req.validated.body,
    buildAuditCtx(req)
  );
  return ApiResponse.send(res, 200, "Spotlight updated successfully", { arena });
};

export const deleteSpotlight = async (req, res) => {
  const result = await funArenaService.deleteSpotlight(
    req.validated.params.id,
    req.validated.params.slug,
    buildAuditCtx(req)
  );
  const msg = result.softDeleted
    ? "Spotlight deactivated because questions reference it"
    : "Spotlight deleted successfully";
  return ApiResponse.send(res, 200, msg, result);
};
