import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as chapterService from "../services/chapter.service.js";

export const listChapters = async (req, res) => {
  const { items, meta } = await chapterService.listChapters(req.validated.query);
  return ApiResponse.send(res, 200, "Chapters fetched successfully", { chapters: items }, meta);
};

export const getChapterById = async (req, res) => {
  const chapter = await chapterService.getChapterById(req.validated.params.id);
  return ApiResponse.send(res, 200, "Chapter fetched successfully", { chapter });
};

export const createChapter = async (req, res) => {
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
