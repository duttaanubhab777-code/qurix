import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as testService from "../services/test.service.js";

export const generateAutoTest = async (req, res) => {
  const test = await testService.generateAutoTest(
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Auto test generated successfully", { test });
};

export const createManualTest = async (req, res) => {
  const test = await testService.createManualTest(
    req.validated.body,
    extractAuditContext(req),
    req.user
  );
  return ApiResponse.send(res, 201, "Manual test created successfully", { test });
};

export const listTests = async (req, res) => {
  const { items, meta } = await testService.listTests(req.validated.query, req.user);
  return ApiResponse.send(res, 200, "Tests fetched successfully", { tests: items }, meta);
};

export const getTestById = async (req, res) => {
  const test = await testService.getTestById(req.validated.params.id, req.user);
  return ApiResponse.send(res, 200, "Test fetched successfully", { test });
};

export const deleteTest = async (req, res) => {
  const result = await testService.deleteTest(
    req.validated.params.id,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Test deleted successfully", result);
};
