import mongoose from "mongoose";

// ১. লগইন Refresh Token সেশন (মাল্টি-ডিভাইস সাপোর্ট + লগআউট/রিভোক)
const authSessionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        refreshTokenHash: {
            type: String,
            required: true,
            unique: true,
            select: false
        },
        userAgent: {
            type: String,
            default: ""
        },
        ipAddress: {
            type: String,
            default: ""
        },
        isRevoked: {
            type: Boolean,
            default: false
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    { timestamps: true }
);

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// ২. Hosted OTP Verify চলাকালীন টেম্পোরারি রেজিস্ট্রেশন / ফরগট-পাসওয়ার্ড ডেটা
const pendingAuthSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            index: true
        },
        purpose: {
            type: String,
            enum: ["register", "forgot_password"],
            required: true
        },
        payload: {
            fullName: { type: String, trim: true },
            username: { type: String, lowercase: true, trim: true },
            phone: { type: String, default: null },
            passwordHash: { type: String, select: false }
        },
        expiresAt: {
            type: Date,
            required: true
        }
    },
    { timestamps: true }
);

pendingAuthSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthSession = mongoose.model("AuthSession", authSessionSchema);
export const PendingAuth = mongoose.model("PendingAuth", pendingAuthSchema);
