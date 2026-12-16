import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { Chapter } from "../models/chapter.model.js";
import { extractAuditContext } from "../utils/audit.js";
import * as chapterService from "../services/chapter.service.js";

const assertTeacherSubjectScope = (user, subjectId) => {
  if (!user || normalizeRole(user.role) !== ROLES.TEACHER) return;
  const assigned = user.assignedSubjectIds || [];
  if (assigned.length === 0) return; // empty = all subjects
  if (!assigned.includes(String(subjectId))) {
    throw ApiError.forbidden("You can only add chapters or topics to your assigned subjects");
  }
};

export const listChapters = async (req, res) => {
  const { items, meta } = await chapterService.listChapters(req.validated.query);
  return ApiResponse.send(res, 200, "Chapters fetched successfully", { chapters: items }, meta);
};

export const getChapterById = async (req, res) => {
  const chapter = await chapterService.getChapterById(req.validated.params.id);
  return ApiResponse.send(res, 200, "Chapter fetched successfully", { chapter });
};

export const createChapter = async (req, res) => {
  assertTeacherSubjectScope(req.user, req.validated.body.subjectId);
  const chapter = await chapterService.createChapter(
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Chapter created successfully", { chapter });
};

export const updateChapter = async (req, res) => {
  const chapter = await chapterService.updateChapter(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Chapter updated successfully", { chapter });
};

export const addChapterTopic = async (req, res) => {
  if (normalizeRole(req.user?.role) === ROLES.TEACHER && req.user.assignedSubjectIds?.length > 0) {
    const ch = await Chapter.findById(req.validated.params.id).select("subjectId").lean();
    if (ch) assertTeacherSubjectScope(req.user, ch.subjectId);
  }
  const chapter = await chapterService.addChapterTopic(
    req.validated.params.id,
    req.validated.body,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Topic added to chapter successfully", { chapter });
};

export const removeChapterTopic = async (req, res) => {
  const chapter = await chapterService.removeChapterTopic(
    req.validated.params.id,
    req.validated.params.topicSlug,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Topic removed from chapter successfully", { chapter });
};

export const deleteChapter = async (req, res) => {
  const result = await chapterService.deleteChapter(
    req.validated.params.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Chapter deleted successfully", result);
};

export const mergeChapter = async (req, res) => {
  const result = await chapterService.mergeChapters(
    req.validated.params.id,
    req.validated.body.targetChapterId,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Chapter merged successfully", result);
};
