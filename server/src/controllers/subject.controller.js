import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as subjectService from "../services/subject.service.js";

export const listSubjects = async (req, res) => {
  const { items, meta } = await subjectService.listSubjects(req.validated.query);
  return ApiResponse.send(res, 200, "Subjects fetched successfully", { subjects: items }, meta);
};

export const getSubjectById = async (req, res) => {
  const subject = await subjectService.getSubjectById(req.validated.params.id);
  return ApiResponse.send(res, 200, "Subject fetched successfully", { subject });
};

export const createSubject = async (req, res) => {
  const subject = await subjectService.createSubject(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Subject created successfully", { subject });
};

export const updateSubject = async (req, res) => {
  const subject = await subjectService.updateSubject(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Subject updated successfully", { subject });
};

export const deleteSubject = async (req, res) => {
  const result = await subjectService.deleteSubject(
    req.validated.params.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Subject deleted successfully", result);
};
