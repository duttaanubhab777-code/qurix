import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as questionService from "../services/question.service.js";

const isPrivilegedUser = (user) =>
  Boolean(
    user &&
      [ROLES.TEACHER, ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(normalizeRole(user.role))
  );

export const checkDuplicateQuestion = async (req, res) => {
  const result = await questionService.checkDuplicateQuestion(req.validated.body);
  return ApiResponse.send(res, 200, "Duplicate check completed", result);
};

export const bulkCheckDuplicateQuestions = async (req, res) => {
  const result = await questionService.bulkCheckDuplicateQuestions(req.body || {});
  return ApiResponse.send(res, 200, "Bulk duplicate check completed", result);
};

export const bulkCreateQuestions = async (req, res) => {
  const idempotencyKey =
    req.validated.body.idempotencyKey ||
    (typeof req.headers["idempotency-key"] === "string"
      ? req.headers["idempotency-key"].trim()
      : "");
  const result = await questionService.bulkCreateQuestions(
    { ...req.validated.body, idempotencyKey },
    extractAuditContext(req),
    req.user.role
  );
  return ApiResponse.send(res, 201, "Bulk question import processed", result);
};

export const listQuestions = async (req, res) => {
  const { items, meta } = await questionService.listQuestions(
    req.validated.query,
    { isPrivileged: isPrivilegedUser(req.user) }
  );
  return ApiResponse.send(
    res,
    200,
    "Questions fetched successfully",
    { questions: items },
    meta
  );
};

export const getQuestionRevisions = async (req, res) => {
  const data = await questionService.getQuestionRevisions(req.validated.params.id);
  return ApiResponse.send(res, 200, "Question revisions fetched successfully", data);
};

export const getQuestionById = async (req, res) => {
  const question = await questionService.getQuestionById(
    req.validated.params.id,
    {
      isPrivileged: isPrivilegedUser(req.user),
      includeAnswer: req.validated.query.includeAnswer,
    }
  );
  return ApiResponse.send(res, 200, "Question fetched successfully", { question });
};

export const createQuestion = async (req, res) => {
  const question = await questionService.createQuestion(
    req.validated.body,
    extractAuditContext(req),
    req.user.role
  );
  return ApiResponse.send(res, 201, "Question created successfully", { question });
};

export const updateQuestion = async (req, res) => {
  const question = await questionService.updateQuestion(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req),
    req.user
  );
  return ApiResponse.send(res, 200, "Question updated successfully", { question });
};

export const reviewQuestion = async (req, res) => {
  const question = await questionService.reviewQuestion(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req),
    req.user
  );
  return ApiResponse.send(res, 200, "Question review status updated", { question });
};

export const bulkReviewQuestions = async (req, res) => {
  const result = await questionService.bulkReviewQuestions(
    req.validated.body,
    extractAuditContext(req),
    req.user
  );
  return ApiResponse.send(res, 200, "Bulk review completed", result);
};

export const deleteQuestion = async (req, res) => {
  const result = await questionService.deleteQuestion(
    req.validated.params.id,
    extractAuditContext(req),
    req.user
  );
  return ApiResponse.send(res, 200, "Question deleted successfully", result);
};

export const bulkAssignSpotlight = async (req, res) => {
  const result = await questionService.bulkAssignSpotlight(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Spotlight assigned to questions", result);
};
