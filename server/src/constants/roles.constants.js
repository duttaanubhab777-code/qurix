export const ROLES = Object.freeze({
  STUDENT: "STUDENT",
  TEACHER: "TEACHER",
  /** @deprecated Alias kept for 1 release during REVIEWER -> TEACHER migration */
  REVIEWER: "REVIEWER",
  ADMIN: "ADMIN",
  SUPER_ADMIN: "SUPER_ADMIN",
});

export const CANONICAL_ROLES = Object.freeze([
  ROLES.STUDENT,
  ROLES.TEACHER,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
]);

export const STAFF_ROLES = Object.freeze([
  ROLES.TEACHER,
  ROLES.REVIEWER,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
]);

export const ROLE_RANK = Object.freeze({
  [ROLES.STUDENT]: 1,
  [ROLES.TEACHER]: 2,
  [ROLES.REVIEWER]: 2,
  [ROLES.ADMIN]: 3,
  [ROLES.SUPER_ADMIN]: 4,
});

/**
 * Normalizes legacy REVIEWER role to TEACHER on read/check.
 */
export const normalizeRole = (role) => {
  if (!role) return ROLES.STUDENT;
  const upper = String(role).trim().toUpperCase();
  if (upper === ROLES.REVIEWER) return ROLES.TEACHER;
  return upper;
};

export const isStaffRole = (role) => STAFF_ROLES.includes(normalizeRole(role));

export const USER_STATUSES = Object.freeze({
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
  DELETED: "DELETED",
});

export const ROLE_VALUES = Object.values(ROLES);
export const USER_STATUS_VALUES = Object.values(USER_STATUSES);
