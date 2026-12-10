import mongoose from "mongoose";
import { QUESTION_DOMAIN_VALUES } from "../constants/question.constants.js";
import { POINT_REASON_VALUES } from "../constants/status.constants.js";

const pointTransactionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        // ACADEMIC হলে academicPoints + totalPoints বাড়বে; NON_ACADEMIC হলে nonAcademicPoints + totalPoints
        domain: {
            type: String,
            enum: QUESTION_DOMAIN_VALUES,
            required: true,
            index: true
        },
        amount: {
            type: Number,
            required: true
        },
        reason: {
            type: String,
            enum: POINT_REASON_VALUES,
            required: true
        },
        refType: {
            type: String,
            default: "TestAttempt"
        },
        refId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },
        // UNIQUE KEY — একই টেস্ট বা বোনাসে ২ বার পয়েন্ট দেওয়া ১০০% অসম্ভব
        idempotencyKey: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        note: {
            type: String,
            trim: true,
            default: ""
        }
    },
    { timestamps: true }
);

pointTransactionSchema.index({ userId: 1, createdAt: -1 });

export const PointTransaction = mongoose.model(
    "PointTransaction",
    pointTransactionSchema
);
