import mongoose from "mongoose";
import {
  QUESTION_EXAM_ROLES,
  QUESTION_EXAM_ROLE_VALUES,
  MAPPING_STATUSES,
  MAPPING_STATUS_VALUES,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_VALUES,
} from "../constants/curriculum.constants.js";

const questionExamMappingSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      required: true,
      index: true,
    },
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
      index: true,
    },
    // Explicitly distinguishes syllabus eligibility, actual past-paper occurrence, practice pool, and competitive tagging
    role: {
      type: String,
      enum: QUESTION_EXAM_ROLE_VALUES,
      required: true,
      default: QUESTION_EXAM_ROLES.PRACTICE_POOL,
      index: true,
    },
    examYear: {
      type: Number,
      default: null,
      min: 1950,
      max: 2100,
    },
    examSession: {
      type: String,
      trim: true,
      default: "", // e.g. "Jan Session", "April Session", "2026-27"
    },
    paperCode: {
      type: String,
      trim: true,
      default: "", // e.g. "Paper 1", "Set A"
    },
    shift: {
      type: String,
      trim: true,
      default: "", // e.g. "Shift 1", "Morning"
    },
    questionNumberInPaper: {
      type: Number,
      default: null,
      min: 1,
    },
    marksInPaper: {
      type: Number,
      default: null,
      min: 0,
    },
    sourceReference: {
      type: String,
      trim: true,
      default: "",
    },
    mappingSource: {
      type: String,
      trim: true,
      default: "MANUAL", // MANUAL | MIGRATION | BULK_IMPORT
    },
    status: {
      type: String,
      enum: MAPPING_STATUS_VALUES,
      default: MAPPING_STATUSES.ACTIVE,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUS_VALUES,
      default: VERIFICATION_STATUSES.UNVERIFIED,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    verificationNote: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    archiveReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

// Prevent accidental duplicate ACTIVE exam/past-paper occurrence mappings while retaining archived history
questionExamMappingSchema.index(
  { questionId: 1, examId: 1, role: 1, examYear: 1, paperCode: 1, shift: 1 },
  {
    unique: true,
    partialFilterExpression: { status: MAPPING_STATUSES.ACTIVE },
  }
);

questionExamMappingSchema.index({ examId: 1, role: 1, status: 1, verificationStatus: 1, examYear: -1 });
questionExamMappingSchema.index({ questionId: 1, status: 1, verificationStatus: 1 });

export const QuestionExamMapping =
  mongoose.models.QuestionExamMapping ||
  mongoose.model("QuestionExamMapping", questionExamMappingSchema);
