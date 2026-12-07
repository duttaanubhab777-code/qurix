export const ROLES = Object.freeze({
    STUDENT: "STUDENT",
    REVIEWER: "REVIEWER",
    ADMIN: "ADMIN",
    SUPER_ADMIN: "SUPER_ADMIN"
});

export const USER_STATUSES = Object.freeze({
    ACTIVE: "ACTIVE",
    SUSPENDED: "SUSPENDED",
    DELETED: "DELETED"
});

export const ROLE_VALUES = Object.values(ROLES);
export const USER_STATUS_VALUES = Object.values(USER_STATUSES);
