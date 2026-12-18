import { ApiResponse } from "../utils/ApiResponse.js";
import * as userService from "../services/user.service.js";

export const getProfile = async (req, res) => {
  const user = await userService.getUserProfile(req.user.id);
  return ApiResponse.send(res, 200, "Profile fetched successfully", { user });
};

export const updateProfile = async (req, res) => {
  const user = await userService.updateUserProfile(req.user.id, req.validated.body);
  return ApiResponse.send(res, 200, "Profile updated successfully", { user });
};

export const changePassword = async (req, res) => {
  const data = await userService.changeUserPassword(req.user.id, req.validated.body);
  return ApiResponse.send(res, 200, "Password changed successfully", data);
};

export const getRecommendations = async (req, res) => {
  const data = await userService.getUserRecommendations(req.user.id);
  return ApiResponse.send(res, 200, "Recommendations fetched successfully", data);
};
