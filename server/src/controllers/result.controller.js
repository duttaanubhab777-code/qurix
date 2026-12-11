import { ApiResponse } from "../utils/ApiResponse.js";
import * as resultService from "../services/result.service.js";

export const listMyResults = async (req, res) => {
  const { items, meta } = await resultService.listMyResults(
    req.user.id,
    req.validated.query
  );
  return ApiResponse.send(res, 200, "Results fetched successfully", { results: items }, meta);
};

export const getResultById = async (req, res) => {
  const data = await resultService.getResultById(req.validated.params.id, req.user);
  return ApiResponse.send(res, 200, "Result details fetched successfully", data);
};
