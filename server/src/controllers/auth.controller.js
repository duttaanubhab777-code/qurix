import { ACCESS_TOKEN_TTL_MS, REFRESH_TOKEN_TTL_MS } from "../config/env.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { getAuthCookieOptions } from "../utils/generateToken.js";
import * as authService from "../services/auth.service.js";

const setAuthCookies = (res, req, accessToken, refreshToken) => {
  res.cookie(
    "accessToken",
    accessToken,
    getAuthCookieOptions(ACCESS_TOKEN_TTL_MS, req)
  );
  res.cookie(
    "refreshToken",
    refreshToken,
    getAuthCookieOptions(REFRESH_TOKEN_TTL_MS, req)
  );
};

const clearAuthCookies = (res, req) => {
  const opts = getAuthCookieOptions(0, req);
  res.clearCookie("accessToken", opts);
  res.clearCookie("refreshToken", opts);
};

const getRequestMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || "",
  userAgent: req.headers["user-agent"] || "",
  platform: req.body?.platform || "WEB",
});

export const login = async (req, res) => {
  const result = await authService.loginUser(req.body, getRequestMeta(req));
  setAuthCookies(res, req, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 200, "Logged in successfully", {
    user: result.user,
  });
};

export const refresh = async (req, res) => {
  const candidates = [req.cookies?.refreshToken, req.body?.refreshToken].filter(Boolean);
  const result = await authService.refreshSession(candidates, getRequestMeta(req));
  setAuthCookies(res, req, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 200, "Session refreshed successfully", {
    user: result.user,
  });
};

export const logout = async (req, res) => {
  const candidates = [req.cookies?.refreshToken, req.body?.refreshToken].filter(Boolean);
  await authService.logoutSession(candidates);
  clearAuthCookies(res, req);

  return ApiResponse.send(res, 200, "Logged out successfully");
};

export const logoutAll = async (req, res) => {
  await authService.revokeAllUserSessions(req.user.id);
  clearAuthCookies(res, req);

  return ApiResponse.send(res, 200, "Logged out from all devices successfully");
};

export const listSessions = async (req, res) => {
  const sessions = await authService.listUserSessions(req.user.id);
  return ApiResponse.send(res, 200, "Active sessions fetched successfully", { sessions });
};

export const getMe = async (req, res) => {
  return ApiResponse.send(res, 200, "Current user profile", {
    user: {
      id: req.user.id,
      fullName: req.user.fullName,
      username: req.user.username,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
      permissions: req.user.permissions || [],
      assignedSubjectIds: req.user.assignedSubjectIds || [],
      preferences: req.user.preferences || { theme: "system", language: "EN", motion: "auto" },
      leaderboardOptOut: Boolean(req.user.leaderboardOptOut),
      isEmailVerified: req.user.isEmailVerified,
      avatarUrl: req.user.avatarUrl,
      classLevels: req.user.classLevels || [],
      gamification: req.user.gamification,
    },
  });
};
