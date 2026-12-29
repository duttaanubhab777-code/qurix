import mongoose from "mongoose";
import {
  SUBJECT_CATEGORIES,
  SUBJECT_CATEGORY_VALUES,
} from "../constants/curriculum.constants.js";

const curriculumSubjectSchema = new mongoose.Schema(
  {
    curriculumVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CurriculumVersion",
      required: true,
      index: true,
    },
    // Optional link to canonical Subject for cross-board analytics & backward compatibility
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true, // Board-specific name, e.g. "Physical Science", "Science", "Physics"
    },
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true, // Board-specific subject code, e.g. "PHSC", "SCI", "PHY"
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      enum: SUBJECT_CATEGORY_VALUES,
      default: SUBJECT_CATEGORIES.COMPULSORY,
      index: true,
    },
    subjectGroup: {
      type: String,
      trim: true,
      default: "", // e.g. "First Language", "Science Stream", "Elective Group A"
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxMarks: {
      type: Number,
      default: null,
      min: 1,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

curriculumSubjectSchema.index({ curriculumVersionId: 1, slug: 1 }, { unique: true });
curriculumSubjectSchema.index({ curriculumVersionId: 1, order: 1, name: 1 });

export const CurriculumSubject =
  mongoose.models.CurriculumSubject ||
  mongoose.model("CurriculumSubject", curriculumSubjectSchema);
