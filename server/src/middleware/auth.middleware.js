import jwt from "jsonwebtoken";
import { env, isAdminEmail } from "../config/env.js";
import { User } from "../models/user.model.js";
import { ROLES, USER_STATUSES } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";

const extractAccessToken = req => {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        return authHeader.slice(7).trim();
    }
    if (req.cookies?.accessToken) {
        return req.cookies.accessToken;
    }
    return null;
};

const resolveAuthenticatedUser = async token => {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
    const user = await User.findById(decoded.sub).lean();

    if (!user) {
        throw ApiError.unauthorized("User account no longer exists");
    }
    if (user.status !== USER_STATUSES.ACTIVE) {
        throw ApiError.forbidden("Your account is suspended or inactive");
    }

    // .env-এর ADMIN_EMAILS এবং DB—দুটোতেই থাকলে তবেই ADMIN রোল পাবে
    const effectiveRole = isAdminEmail(user.email)
        ? ROLES.ADMIN
        : user.role === ROLES.ADMIN
          ? ROLES.STUDENT
          : user.role;

    return {
        ...user,
        id: user._id.toString(),
        role: effectiveRole
    };
};

export const requireAuth = async (req, _res, next) => {
    const token = extractAccessToken(req);
    if (!token) {
        throw ApiError.unauthorized("Authentication required");
    }

    req.user = await resolveAuthenticatedUser(token);
    next();
};

/**
 * পাবলিক রাউটে টোকেন থাকলে req.user সেট করে, না থাকলে বা এক্সপায়ার হলে req.user = null রেখে এগিয়ে যায়।
 */
export const optionalAuth = async (req, _res, next) => {
    const token = extractAccessToken(req);
    if (!token) {
        req.user = null;
        return next();
    }

    try {
        req.user = await resolveAuthenticatedUser(token);
    } catch {
        req.user = null;
    }
    next();
};
