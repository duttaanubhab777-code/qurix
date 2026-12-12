import { ApiResponse } from "../utils/ApiResponse.js";
import { getAuthCookieOptions } from "../utils/generateToken.js";
import * as authService from "../services/auth.service.js";

const ACCESS_COOKIE_MS = 2 * 60 * 60 * 1000;
const REFRESH_COOKIE_MS = 30 * 24 * 60 * 60 * 1000;

const setAuthCookies = (res, accessToken, refreshToken) => {
  res.cookie("accessToken", accessToken, getAuthCookieOptions(ACCESS_COOKIE_MS));
  res.cookie("refreshToken", refreshToken, getAuthCookieOptions(REFRESH_COOKIE_MS));
};

const clearAuthCookies = (res) => {
  const opts = getAuthCookieOptions(0);
  delete opts.maxAge;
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
  setAuthCookies(res, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 201, "Account registered successfully", result);
};

export const login = async (req, res) => {
  const result = await authService.loginUser(req.body, getRequestMeta(req));
  setAuthCookies(res, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 200, "Logged in successfully", result);
};

export const refresh = async (req, res) => {
  // Prefer body refreshToken (actively synced by SPA), fallback to HttpOnly cookie
  const candidates = [req.body?.refreshToken, req.cookies?.refreshToken].filter(Boolean);
  const result = await authService.refreshSession(candidates, getRequestMeta(req));
  setAuthCookies(res, result.accessToken, result.refreshToken);

  return ApiResponse.send(res, 200, "Session refreshed successfully", result);
};

export const logout = async (req, res) => {
  const candidates = [req.body?.refreshToken, req.cookies?.refreshToken].filter(Boolean);
  await authService.logoutSession(candidates);

  clearAuthCookies(res);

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
