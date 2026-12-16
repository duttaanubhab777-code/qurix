import { ROLES, ROLE_RANK, normalizeRole } from "../constants/roles.constants.js";
import { isSuperAdminBootstrapEmail } from "../config/env.js";

/**
 * Pure RBAC hierarchy guard for user management actions (role change, status change,
 * session revocation, subject assignment).
 *
 * Rules:
 * 1. Nobody may modify their own role or account status through user management.
 * 2. Root Super Admin accounts listed in `.env` (`SUPER_ADMIN_EMAILS`) are immutable —
 *    nobody (not even another SUPER_ADMIN) may change their role, status, or revoke sessions.
 * 3. SUPER_ADMIN holds highest authority and can manage any other non-protected user
 *    (including promoting/demoting DB-assigned SUPER_ADMIN, ADMIN, TEACHER, or STUDENT).
 * 4. ADMIN can only manage STUDENT and TEACHER (strictly lower rank) and assign STUDENT/TEACHER.
 *
 * Returns `{ allowed: boolean, reason?: string }`.
 */
export const canManageUser = (actor, target, { nextRole, nextStatus } = {}) => {
  if (!actor || !target) {
    return { allowed: false, reason: "Actor and target user are required" };
  }

  const actorId = String(actor.id || actor._id || "");
  const targetId = String(target.id || target._id || "");
  const actorRole = normalizeRole(actor.role);
  const targetRole = normalizeRole(target.role);

  // Nobody may change their own role, status, or admin state through user management
  if (actorId && targetId && actorId === targetId) {
    return { allowed: false, reason: "You cannot modify your own role or account status" };
  }

  // Root SUPER_ADMIN_EMAILS configured in .env are strictly protected from everyone
  if (target.isProtectedSuperAdmin || isSuperAdminBootstrapEmail(target.email)) {
    return {
      allowed: false,
      reason: "Protected Super Admin accounts configured in environment variables cannot be modified",
    };
  }

  // Only ADMIN and SUPER_ADMIN can manage other users
  if (actorRole !== ROLES.ADMIN && actorRole !== ROLES.SUPER_ADMIN) {
    return { allowed: false, reason: "Only administrators can manage user accounts" };
  }

  const actorRank = ROLE_RANK[actorRole] || 0;
  const targetRank = ROLE_RANK[targetRole] || 0;

  // ADMIN can only manage STUDENT and TEACHER (strictly lower rank)
  if (actorRole === ROLES.ADMIN) {
    if (targetRank >= actorRank) {
      return {
        allowed: false,
        reason: "Admins cannot modify other Admins or Super Admins",
      };
    }

    if (nextRole !== undefined) {
      const normalizedNext = normalizeRole(nextRole);
      if (normalizedNext !== ROLES.STUDENT && normalizedNext !== ROLES.TEACHER) {
        return {
          allowed: false,
          reason: "Admins can only assign Student or Teacher roles",
        };
      }
    }
  }

  // SUPER_ADMIN role is strictly controlled by SUPER_ADMIN_EMAILS in .env — never assignable via API
  if (nextRole !== undefined) {
    const normalizedNext = normalizeRole(nextRole);
    if (normalizedNext === ROLES.SUPER_ADMIN) {
      return {
        allowed: false,
        reason: "Super Admin role can only be assigned via SUPER_ADMIN_EMAILS environment variable",
      };
    }
    if (![ROLES.STUDENT, ROLES.TEACHER, ROLES.ADMIN].includes(normalizedNext)) {
      return { allowed: false, reason: `Invalid target role: ${nextRole}` };
    }
  }

  if (nextStatus !== undefined) {
    if (!["ACTIVE", "SUSPENDED", "DELETED"].includes(String(nextStatus).toUpperCase())) {
      return { allowed: false, reason: `Invalid target status: ${nextStatus}` };
    }
  }

  return { allowed: true };
};
