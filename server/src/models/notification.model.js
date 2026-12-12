import mongoose from "mongoose";

const { Schema } = mongoose;

export const NOTIFICATION_TYPES = Object.freeze([
  "QUESTION_APPROVED",
  "QUESTION_REJECTED",
  "GRADING_COMPLETED",
  "ACCOUNT_ACTION",
  "SYSTEM",
]);

const notificationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: "SYSTEM",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    body: {
      type: String,
      default: "",
      trim: true,
      maxlength: 400,
    },
    link: {
      type: String,
      default: "",
      trim: true,
      maxlength: 250,
    },
    meta: {
      type: Schema.Types.Mixed,
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

notificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

export const Notification = mongoose.model("Notification", notificationSchema);
