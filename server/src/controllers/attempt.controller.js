import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as attemptService from "../services/attempt.service.js";

export const listActiveAttempts = async (req, res) => {
  const data = await attemptService.listActiveAttempts(req.user.id);
  return ApiResponse.send(res, 200, "Active attempts fetched", data);
};

export const getAttemptById = async (req, res) => {
  const data = await attemptService.getAttemptById(
    req.validated.params.id,
    req.user
  );
  return ApiResponse.send(res, 200, "Attempt fetched", data);
};

export const startAttempt = async (req, res) => {
  const data = await attemptService.startAttempt(req.validated.body, req.user.id);
  return ApiResponse.send(
    res,
    data.resumed ? 200 : 201,
    data.resumed ? "Resumed active attempt" : "Test attempt started",
    data
  );
};

export const saveResponse = async (req, res) => {
  const data = await attemptService.saveResponse(
    req.validated.params.id,
    req.user.id,
    req.validated.body
  );
  return ApiResponse.send(res, 200, "Response saved", data);
};

export const startSection = async (req, res) => {
  const data = await attemptService.markSectionStarted(
    req.validated.params.id,
    req.user.id,
    req.validated.body.sectionKey
  );
  return ApiResponse.send(res, 200, "Section timer started", data);
};

export const saveBulkResponses = async (req, res) => {
  const data = await attemptService.saveBulkResponses(
    req.validated.params.id,
    req.user.id,
    req.validated.body.responses
  );
  return ApiResponse.send(res, 200, "Responses saved", data);
};

export const recordProctoringEvent = async (req, res) => {
  const data = await attemptService.recordProctoringEvent(
    req.validated.params.id,
    req.user.id,
    req.validated.body.eventType
  );
  return ApiResponse.send(res, 200, "Proctoring event recorded", data);
};

export const submitAttempt = async (req, res) => {
  const data = await attemptService.submitAttempt(
    req.validated.params.id,
    req.user.id,
    {
      responses: req.validated.body?.responses,
      autoSubmitReason: req.validated.body?.autoSubmitReason,
    }
  );
  return ApiResponse.send(res, 200, "Attempt submitted and evaluated", data);
};

export const listPendingManualGrading = async (req, res) => {
  const { items, meta } = await attemptService.listPendingManualGrading(
    req.validated.query,
    req.user
  );
  return ApiResponse.send(
    res,
    200,
    "Pending manual grading queue fetched",
    { pendingResults: items },
    meta
  );
};

export const gradeManualResponses = async (req, res) => {
  const data = await attemptService.gradeManualResponses(
    req.validated.params.id,
    req.validated.body.grades,
    extractAuditContext(req),
    req.user
  );
  return ApiResponse.send(res, 200, "Manual grades updated and result recalculated", data);
};
