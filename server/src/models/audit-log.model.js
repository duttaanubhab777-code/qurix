import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
    {
        actorId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        action: {
            type: String,
            required: true,
            uppercase: true,
            trim: true, // যেমন "QUESTION_DELETED", "BLUEPRINT_PUBLISHED", "USER_SUSPENDED"
            index: true
        },
        resourceType: {
            type: String,
            required: true,
            trim: true // যেমন "Question", "Blueprint", "User"
        },
        resourceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },
        ipAddress: {
            type: String,
            default: ""
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        }
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

// ৯০ দিন পর পুরোনো অডিট লগ অটোমেটিক ডিলিট হবে (ডেটাবেস কখনো ভরবে না)
auditLogSchema.index(
    { createdAt: 1 },
    { expireAfterSeconds: 90 * 24 * 60 * 60 }
);

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);
