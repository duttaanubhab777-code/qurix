import mongoose from "mongoose";
import {
  ACADEMIC_SESSION_STATUSES,
  ACADEMIC_SESSION_STATUS_VALUES,
} from "../constants/curriculum.constants.js";

const academicSessionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true, // e.g. "2026-27"
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true, // e.g. "2026_27"
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ACADEMIC_SESSION_STATUS_VALUES,
      default: ACADEMIC_SESSION_STATUSES.ACTIVE,
      index: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

academicSessionSchema.index({ status: 1, startDate: -1 });

export const AcademicSession =
  mongoose.models.AcademicSession ||
  mongoose.model("AcademicSession", academicSessionSchema);
