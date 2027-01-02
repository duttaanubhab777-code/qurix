import mongoose from "mongoose";
import {
  CURRICULUM_VERSION_STATUSES,
  CURRICULUM_VERSION_STATUS_VALUES,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_VALUES,
} from "../constants/curriculum.constants.js";

const sourceReferenceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    url: { type: String, trim: true, default: "" },
    issuingAuthority: { type: String, trim: true, default: "" },
    sourceType: {
      type: String,
      enum: ["SYLLABUS", "NOTIFICATION", "CORRIGENDUM", "CLARIFICATION", "OTHER"],
      default: "SYLLABUS",
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUS_VALUES,
      default: VERIFICATION_STATUSES.UNVERIFIED,
    },
    documentCode: { type: String, trim: true, default: "" },
    documentAssetUrl: { type: String, trim: true, default: "" },
    publishedDate: { type: Date, default: null },
    effectiveDate: { type: Date, default: null },
    retrievedAt: { type: Date, default: null },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: { type: Date, default: null },
    notes: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const curriculumVersionSchema = new mongoose.Schema(
  {
    boardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Board",
      required: true,
      index: true,
    },
    classId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GradeClass",
      required: true,
      index: true,
    },
    academicSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicSession",
      required: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    versionLabel: {
      type: String,
      required: true,
      trim: true, // e.g. "v1 (2026-27 Official)" or "v2 (Corrigendum Aug 2026)"
    },
    effectiveFrom: {
      type: Date,
      default: null,
    },
    effectiveTo: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: CURRICULUM_VERSION_STATUS_VALUES,
      default: CURRICULUM_VERSION_STATUSES.DRAFT,
      index: true,
    },
    sourceReferences: {
      type: [sourceReferenceSchema],
      default: [],
    },
    changeSummary: {
      type: String,
      trim: true,
      default: "",
    },
    previousVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CurriculumVersion",
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent accidental duplicate version numbers for the same Board + Class + Session
curriculumVersionSchema.index(
  { boardId: 1, classId: 1, academicSessionId: 1, version: 1 },
  { unique: true }
);

// At most one actively PUBLISHED curriculum version per Board + Class + Session
curriculumVersionSchema.index(
  { boardId: 1, classId: 1, academicSessionId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: CURRICULUM_VERSION_STATUSES.PUBLISHED },
  }
);

curriculumVersionSchema.index({ status: 1, boardId: 1, classId: 1, publishedAt: -1 });

export const CurriculumVersion =
  mongoose.models.CurriculumVersion ||
  mongoose.model("CurriculumVersion", curriculumVersionSchema);
