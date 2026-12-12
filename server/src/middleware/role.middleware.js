import { normalizeRole } from "../constants/roles.constants.js";
import { hasPermission } from "../constants/permissions.constants.js";
import { ApiError } from "../utils/ApiError.js";

/**
 * Role guard. Normalizes legacy REVIEWER to TEACHER; trusts DB role resolved in requireAuth.
 */
export const requireRole = (...allowedRoles) => {
  const normalizedAllowed = new Set(allowedRoles.map(normalizeRole));
  return (req, _res, next) => {
    if (!req.user) {
      throw ApiError.unauthorized("Authentication required");
    }

    const userRole = normalizeRole(req.user.role);
    if (!normalizedAllowed.has(userRole)) {
      throw ApiError.forbidden("You do not have permission to perform this action");
    }

    next();
  };
};

/**
 * Permission guard backed by the centralized ROLE_PERMISSIONS matrix.
 * Passes if the user has ANY of the listed permissions.
 */
export const requirePermission = (...requiredPermissions) => (req, _res, next) => {
  if (!req.user) {
    throw ApiError.unauthorized("Authentication required");
  }

  const userRole = normalizeRole(req.user.role);
  const ok = requiredPermissions.some((perm) => hasPermission(userRole, perm));
  if (!ok) {
    throw ApiError.forbidden("You do not have permission to perform this action");
  }

  next();
};
