import mongoose from "mongoose";
import {
  BOARD_TYPES,
  BOARD_TYPE_VALUES,
  BOARD_STATUSES,
  BOARD_STATUS_VALUES,
} from "../constants/curriculum.constants.js";

const boardSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true, // e.g. "West Bengal Board of Secondary Education"
    },
    shortName: {
      type: String,
      trim: true,
      default: "", // e.g. "WBBSE"
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true, // e.g. "WBBSE", "WBCHSE", "CBSE", "CISCE"
    },
    country: {
      type: String,
      trim: true,
      default: "India",
    },
    state: {
      type: String,
      trim: true,
      default: null, // nullable for national/international boards
    },
    boardType: {
      type: String,
      enum: BOARD_TYPE_VALUES,
      default: BOARD_TYPES.STATE,
      index: true,
    },
    websiteUrl: {
      type: String,
      trim: true,
      default: "",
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
  },
  { timestamps: true }
);

boardSchema.index({ status: 1, boardType: 1, name: 1 });

export const Board = mongoose.models.Board || mongoose.model("Board", boardSchema);
