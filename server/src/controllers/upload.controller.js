import { ApiResponse } from "../utils/ApiResponse.js";
import { ApiError } from "../utils/ApiError.js";
import { extractAuditContext } from "../utils/audit.js";
import * as uploadService from "../services/upload.service.js";

export const uploadAvatar = async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest("Please select a profile photo (max 5MB)");
  }

  const uploaded = await uploadService.uploadBufferToCloudinary({
    buffer: req.file.buffer,
    folder: "qurix/avatars",
    tags: ["qurix_avatar", req.user?.id ? `user_${req.user.id}` : "guest_register"],
    transformation: [
      { width: 400, height: 400, crop: "fill", gravity: "face" },
      { quality: "auto:good", fetch_format: "auto" },
    ],
  });

  return ApiResponse.send(res, 201, "Avatar uploaded successfully", {
    asset: uploaded,
  });
};

export const uploadAnswerSheet = async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest("Please capture a live answer sheet photo");
  }

  await uploadService.assertAnswerSheetQuota({
    attemptId: req.body?.attemptId,
    questionId: req.body?.questionId,
    userId: req.user.id,
  });

  uploadService.maybeTriggerOpportunisticCleanup();

  const uploaded = await uploadService.uploadBufferToCloudinary({
    buffer: req.file.buffer,
    folder: "qurix/answer-sheets",
    tags: ["qurix_answer_sheet", `user_${req.user.id}`],
    uploadedBy: req.user.id,
    attemptId: req.body?.attemptId || null,
    questionId: req.body?.questionId || null,
  });

  return ApiResponse.send(res, 201, "Answer sheet uploaded (auto-deletes in 7 days)", {
    asset: uploaded,
    expiresInDays: 7,
  });
};

export const uploadQuestionAsset = async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest("Please select an image file");
  }

  const replacePublicId = req.body?.replacePublicId || "";
  if (replacePublicId) {
    await uploadService.assertCanDeleteQuestionAsset(String(replacePublicId), req.user);
  }

  const uploaded = await uploadService.uploadBufferToCloudinary({
    buffer: req.file.buffer,
    folder: "qurix/question-assets",
    tags: ["qurix_question_asset", `user_${req.user.id}`],
    replacePublicId,
    uploadedBy: req.user.id,
    extractOcrText: true,
  });

  return ApiResponse.send(res, 201, "Question asset uploaded successfully", {
    asset: uploaded,
  });
};

export const deleteUploadedAsset = async (req, res) => {
  const publicId = req.body?.publicId || req.query?.publicId;
  if (!publicId) {
    throw ApiError.badRequest("publicId is required");
  }

  await uploadService.assertCanDeleteQuestionAsset(String(publicId), req.user);
  const result = await uploadService.destroyCloudinaryAsset(String(publicId));
  return ApiResponse.send(res, 200, "Asset cleanup processed", result);
};

export const parseOcrDocument = async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest("Please upload a PDF or image file for OCR");
  }

  const lang = req.body?.lang || req.query?.lang || "eng";
  const parsed = await uploadService.extractTextFromUploadedFile(req.file, { lang });
  return ApiResponse.send(res, 200, "Document parsed for review", parsed);
};

export const createOcrJob = async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest("Please upload a PDF or image file for OCR");
  }

  const lang = req.body?.lang || req.query?.lang || "eng";
  const job = await uploadService.enqueueOcrJob(req.file, {
    lang,
    userId: req.user.id,
  });
  return ApiResponse.send(res, 202, "OCR job queued", job);
};

export const getOcrJob = async (req, res) => {
  const job = await uploadService.getOcrJobStatus(req.params.id, req.user);
  return ApiResponse.send(res, 200, "OCR job status fetched", job);
};

export const parsePastedText = async (req, res) => {
  const text = req.body?.text;
  const parsed = uploadService.parsePastedQuestionText(text);
  return ApiResponse.send(res, 200, "Text parsed successfully", parsed);
};

export const cleanupExpiredSheets = async (req, res) => {
  const summary = await uploadService.cleanupExpiredAnswerSheets(
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Expired answer sheets cleanup completed", summary);
};
