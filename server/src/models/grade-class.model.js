import mongoose from "mongoose";
import { BOARD_STATUSES, BOARD_STATUS_VALUES } from "../constants/curriculum.constants.js";

const gradeClassSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true, // e.g. "Class 10", "Class 12"
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true, // e.g. "6", "7", ..., "12"
    },
    level: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: BOARD_STATUS_VALUES,
      default: BOARD_STATUSES.ACTIVE,
      index: true,
    },
  },
  { timestamps: true }
);

gradeClassSchema.index({ status: 1, level: 1 });

export const GradeClass =
  mongoose.models.GradeClass || mongoose.model("GradeClass", gradeClassSchema);
