import mongoose from "mongoose";
import {
  MAPPING_STATUSES,
  MAPPING_STATUS_VALUES,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_VALUES,
} from "../constants/curriculum.constants.js";

const questionCurriculumMappingSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      required: true,
      index: true,
    },
    curriculumVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CurriculumVersion",
      required: true,
      index: true,
    },
    curriculumSubjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CurriculumSubject",
      required: true,
      index: true,
    },
    curriculumChapterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CurriculumChapter",
      required: true,
      index: true,
    },
    topicSlug: {
      type: String,
      lowercase: true,
      trim: true,
      default: "", // empty string rather than null for deterministic compound unique index
    },
    mappingStatus: {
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
    mappingSource: {
      type: String,
      trim: true,
      default: "MANUAL", // MANUAL | MIGRATION | BULK_IMPORT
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

// Prevent duplicate ACTIVE mapping of the same question to the exact same version + chapter + topic
// while allowing archived historical mappings to remain preserved and safely restored/re-mapped.
questionCurriculumMappingSchema.index(
  { questionId: 1, curriculumVersionId: 1, curriculumChapterId: 1, topicSlug: 1 },
  {
    unique: true,
    partialFilterExpression: { mappingStatus: MAPPING_STATUSES.ACTIVE },
  }
);

// Fast test-generation & admin filtering lookup
questionCurriculumMappingSchema.index({
  curriculumVersionId: 1,
  curriculumSubjectId: 1,
  curriculumChapterId: 1,
  mappingStatus: 1,
  verificationStatus: 1,
});

questionCurriculumMappingSchema.index({ questionId: 1, mappingStatus: 1, verificationStatus: 1 });

export const QuestionCurriculumMapping =
  mongoose.models.QuestionCurriculumMapping ||
  mongoose.model("QuestionCurriculumMapping", questionCurriculumMappingSchema);
