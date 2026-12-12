import mongoose from "mongoose";
import { PendingAuth } from "./pending-auth.model.js";

const authSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    platform: {
      type: String,
      enum: ["WEB", "ANDROID_APP", "PWA"],
      default: "WEB",
    },
    fcmToken: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: "",
    },
    ipAddress: {
      type: String,
      default: "",
    },
    isRevoked: {
      type: Boolean,
      default: false,
      index: true,
    },
    replacedBySessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AuthSession",
      default: null,
    },
    graceUntil: {
      type: Date,
      default: null,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authSessionSchema.index({ userId: 1, isRevoked: 1, createdAt: 1 });

export const AuthSession =
  mongoose.models.AuthSession ||
  mongoose.model("AuthSession", authSessionSchema);

export { PendingAuth };
