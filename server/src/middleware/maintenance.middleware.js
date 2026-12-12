import { env } from "../config/env.js";
import { getAppSettings } from "../models/app-setting.model.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";

const MAINTENANCE_BYPASS_PATHS = [
  "/health",
  "/auth/login",
  "/auth/logout",
  "/auth/refresh",
  "/auth/me",
  "/admin/settings",
];

let cachedSettings = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5000;

export const invalidateSettingsCache = () => {
  cachedSettings = null;
  cachedAt = 0;
};

const getCachedSettings = async () => {
  if (!env.isTest && cachedSettings && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }
  cachedSettings = await getAppSettings();
  cachedAt = Date.now();
  return cachedSettings;
};

/**
 * Blocks non-admin API traffic with 503 when maintenanceMode is enabled.
 */
export const maintenanceMiddleware = async (req, _res, next) => {
  const path = req.path || "";
  if (MAINTENANCE_BYPASS_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) {
    return next();
  }

  const settings = await getCachedSettings();
  if (!settings.maintenanceMode) return next();

  const role = req.user ? normalizeRole(req.user.role) : null;
  if (role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN) {
    return next();
  }

  return next(
    new ApiError(503, settings.maintenanceMessage || "Service under maintenance", "MAINTENANCE_MODE")
  );
};
