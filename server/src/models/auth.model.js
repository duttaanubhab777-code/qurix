import mongoose from "mongoose";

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
        platform: {
            type: String,
            enum: ["WEB", "ANDROID_APP", "PWA"],
            default: "WEB"
        },
        fcmToken: {
            type: String,
            default: null // ভবিষ্যতে Android Push Notification-এর জন্য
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
