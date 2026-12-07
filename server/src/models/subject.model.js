import mongoose from "mongoose";

const subjectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true, // যেমন "Physics", "Mathematics", "General Knowledge"
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true, // যেমন "physics", "general-knowledge"
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true, // যেমন "PHY", "CHEM", "MATH", "BIO", "GK"
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  { timestamps: true }
);

export const Subject = mongoose.model("Subject", subjectSchema);