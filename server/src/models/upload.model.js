import mongoose from "mongoose";
import {
  QUESTION_DOMAINS,
  QUESTION_DOMAIN_VALUES,
  LANGUAGES,
  LANGUAGE_VALUES,
} from "../constants/question.constants.js";
import {
  UPLOAD_STATUSES,
  UPLOAD_STATUS_VALUES,
} from "../constants/status.constants.js";

const uploadBatchSchema = new mongoose.Schema(
  {
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    commonMetadata: {
      domain: {
        type: String,
        enum: QUESTION_DOMAIN_VALUES,
        default: QUESTION_DOMAINS.ACADEMIC,
      },
      subjectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Subject",
        default: null,
      },
      chapterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Chapter",
        default: null,
      },
      categorySlug: {
        type: String,
        lowercase: true,
        trim: true,
        default: null,
      },
      language: {
        type: String,
        enum: LANGUAGE_VALUES,
        default: LANGUAGES.EN,
      },
      sourceReference: { type: String, trim: true, default: "" },
    },
    status: {
      type: String,
      enum: UPLOAD_STATUS_VALUES,
      default: UPLOAD_STATUSES.CREATED,
      index: true,
    },
    counters: {
      totalFiles: { type: Number, default: 0, min: 0 },
      processedFiles: { type: Number, default: 0, min: 0 },
      failedFiles: { type: Number, default: 0, min: 0 },
    },
    errorMessage: { type: String, default: "" },
  },
  { timestamps: true }
);

const uploadAssetSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UploadBatch",
      default: null,
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    publicId: { type: String, required: true, trim: true, index: true },
    secureUrl: { type: String, required: true, trim: true },
    resourceType: {
      type: String,
      enum: ["IMAGE", "PDF"],
      default: "IMAGE",
    },
    format: { type: String, default: "" },
    bytes: { type: Number, default: 0 },
    sha256: { type: String, trim: true, lowercase: true, default: null, index: true },
    phash: { type: String, trim: true, lowercase: true, default: null, index: true },
    order: { type: Number, default: 0 },
    processingStatus: {
      type: String,
      enum: UPLOAD_STATUS_VALUES,
      default: UPLOAD_STATUSES.UPLOADED,
    },
    extractedText: { type: String, default: "" },
    attemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TestAttempt",
      default: null,
      index: true,
    },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      default: null,
    },
  },
  { timestamps: true }
);

export const UploadBatch =
  mongoose.models.UploadBatch || mongoose.model("UploadBatch", uploadBatchSchema);
export const UploadAsset =
  mongoose.models.UploadAsset || mongoose.model("UploadAsset", uploadAssetSchema);
