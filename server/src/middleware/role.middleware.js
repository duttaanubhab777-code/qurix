import { isAdminEmail } from "../config/env.js";
import { ROLES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";

export const requireRole = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    throw ApiError.unauthorized("Authentication required");
  }

  const hasRole = allowedRoles.includes(req.user.role);
  if (!hasRole) {
    throw ApiError.forbidden("You do not have permission to perform this action");
  }

  // ADMIN রোলের জন্য ডাবল সেফটি: .env-এ ইমেইল থাকতেই হবে
  if (req.user.role === ROLES.ADMIN && !isAdminEmail(req.user.email)) {
    throw ApiError.forbidden("Admin access requires verified .env authorization");
  }

  next();
};
