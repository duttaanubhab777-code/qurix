import mongoose from "mongoose";

const pendingAuthSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: ["register", "forgot_password"],
      required: true,
    },
    fullName: { type: String, trim: true, default: "" },
    username: { type: String, lowercase: true, trim: true, default: "" },
    phone: { type: String, default: null },
    avatarUrl: { type: String, default: null },
    // Security Checklist: পেন্ডিং টেবিলেও পাসওয়ার্ড সবসময় bcrypt হ্যাশ করে রাখা হয়
    passwordHash: { type: String, required: true },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 15 * 60 * 1000),
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true }
);

pendingAuthSchema.index({ email: 1, purpose: 1 }, { unique: true });

export const PendingAuth =
  mongoose.models.PendingAuth ||
  mongoose.model("PendingAuth", pendingAuthSchema);
