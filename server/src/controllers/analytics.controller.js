import { ApiResponse } from "../utils/ApiResponse.js";
import * as analyticsService from "../services/analytics.service.js";

export const getLeaderboard = async (req, res) => {
  const { board, scope, weekKey, entries, myRank, meta } =
    await analyticsService.getLeaderboard(req.validated.query, req.user?.id || null);
  return ApiResponse.send(
    res,
    200,
    "Leaderboard fetched successfully",
    { board, scope, ...(weekKey ? { weekKey } : {}), entries, myRank },
    meta
  );
};

export const getStudentOverview = async (req, res) => {
  const overview = await analyticsService.getStudentOverview(req.user.id);
  return ApiResponse.send(res, 200, "Student analytics fetched successfully", overview);
};

export const getTestAnalytics = async (req, res) => {
  const data = await analyticsService.getTestAnalytics(req.params.testId, req.user);
  return ApiResponse.send(res, 200, "Test analytics fetched successfully", data);
};
