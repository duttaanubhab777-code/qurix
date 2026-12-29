import mongoose from "mongoose";

const curriculumTopicSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    order: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const curriculumChapterSchema = new mongoose.Schema(
  {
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
    // Optional link to legacy Chapter record for non-destructive migration & analytics
    legacyChapterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Chapter",
      default: null,
      index: true,
    },
    // Stable key across versions of the same board/subject to detect renames/reordering in diffs
    canonicalKey: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    chapterNumber: {
      type: String,
      trim: true,
      default: "", // e.g. "1", "2A", "Unit 3"
    },
    order: {
      type: Number,
      default: 0,
      min: 0,
    },
    term: {
      type: String,
      trim: true,
      default: null, // e.g. "SEM_1", "TERM_1", or null
    },
    marksWeightage: {
      type: Number,
      default: null,
      min: 0,
    },
    topics: {
      type: [curriculumTopicSchema],
      default: [],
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

curriculumChapterSchema.index(
  { curriculumVersionId: 1, curriculumSubjectId: 1, slug: 1 },
  { unique: true }
);
curriculumChapterSchema.index({ curriculumSubjectId: 1, order: 1 });

export const CurriculumChapter =
  mongoose.models.CurriculumChapter ||
  mongoose.model("CurriculumChapter", curriculumChapterSchema);
