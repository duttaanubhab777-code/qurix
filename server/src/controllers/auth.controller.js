import { ApiResponse } from "../utils/ApiResponse.js";
import { getAuthCookieOptions } from "../utils/generateToken.js";
import * as authService from "../services/auth.service.js";

const ACCESS_COOKIE_MS = 2 * 60 * 60 * 1000;
const REFRESH_COOKIE_MS = 30 * 24 * 60 * 60 * 1000;

const setAuthCookies = (res, req, accessToken, refreshToken) => {
  res.cookie("accessToken", accessToken, getAuthCookieOptions(ACCESS_COOKIE_MS, req));
  res.cookie("refreshToken", refreshToken, getAuthCookieOptions(REFRESH_COOKIE_MS, req));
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

export const register = async (req, res) => {
  const result = await authService.registerUser(req.body, getRequestMeta(req));
  setAuthCookies(res, req, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 201, "Account registered successfully", {
    user: result.user,
  });
};

export const login = async (req, res) => {
  const result = await authService.loginUser(req.body, getRequestMeta(req));
  setAuthCookies(res, req, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 200, "Logged in successfully", {
    user: result.user,
  });
};

export const refresh = async (req, res) => {
  // Pure HttpOnly cookie first, optional body fallback for non-browser API clients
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

export const getMe = async (req, res) => {
  return ApiResponse.send(res, 200, "Current user profile", {
    user: {
      id: req.user.id,
      fullName: req.user.fullName,
      username: req.user.username,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
      isEmailVerified: req.user.isEmailVerified,
      avatarUrl: req.user.avatarUrl,
      classLevels: req.user.classLevels,
      gamification: req.user.gamification,
    },
  });
};
