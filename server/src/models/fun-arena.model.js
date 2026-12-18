import mongoose from "mongoose";

export const FUN_ARENA_ACCENTS = Object.freeze([
  "red",
  "blue",
  "green",
  "amber",
  "violet",
  "pink",
  "cyan",
]);

export const FUN_SPOTLIGHT_KINDS = Object.freeze([
  "movie",
  "series",
  "comic",
  "format",
  "tournament",
  "team",
  "topic",
]);

const spotlightSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    kind: {
      type: String,
      enum: FUN_SPOTLIGHT_KINDS,
      default: "topic",
    },
    year: { type: Number, default: null },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const funArenaSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 100,
    },
    icon: { type: String, default: "🎬", trim: true, maxlength: 24 },
    accent: {
      type: String,
      enum: FUN_ARENA_ACCENTS,
      default: "violet",
    },
    tagline: { type: String, default: "", trim: true, maxlength: 200 },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    spotlights: {
      type: [spotlightSchema],
      default: [],
    },
  },
  { timestamps: true }
);

funArenaSchema.index({ isActive: 1, order: 1, name: 1 });

export const FunArena =
  mongoose.models.FunArena || mongoose.model("FunArena", funArenaSchema);
