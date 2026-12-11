import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as examService from "../services/exam.service.js";

export const listExams = async (req, res) => {
  const { items, meta } = await examService.listExams(req.validated.query);
  return ApiResponse.send(res, 200, "Exams fetched successfully", { exams: items }, meta);
};

export const getExamById = async (req, res) => {
  const exam = await examService.getExamById(req.validated.params.id);
  return ApiResponse.send(res, 200, "Exam fetched successfully", { exam });
};

export const createExam = async (req, res) => {
  const exam = await examService.createExam(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Exam created successfully", { exam });
};

export const updateExam = async (req, res) => {
  const exam = await examService.updateExam(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Exam updated successfully", { exam });
};

export const deleteExam = async (req, res) => {
  const result = await examService.deleteExam(
    req.validated.params.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Exam deleted successfully", result);
};
