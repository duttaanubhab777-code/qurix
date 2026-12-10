import mongoose from "mongoose";
import { QUESTION_DOMAIN_VALUES } from "../constants/question.constants.js";

const breakdownItemSchema = new mongoose.Schema(
    {
        key: { type: String, required: true }, // sectionKey / subjectId / chapterId / topicSlug
        label: { type: String, default: "" },
        totalQuestions: { type: Number, default: 0, min: 0 },
        correct: { type: Number, default: 0, min: 0 },
        incorrect: { type: Number, default: 0, min: 0 },
        unanswered: { type: Number, default: 0, min: 0 },
        obtainedMarks: { type: Number, default: 0 },
        maxMarks: { type: Number, default: 0, min: 0 },
        accuracyPercent: { type: Number, default: 0, min: 0, max: 100 },
        timeSpentSec: { type: Number, default: 0, min: 0 }
    },
    { _id: false }
);

const resultSchema = new mongoose.Schema(
    {
        // unique: true মানে ডাবল সাবমিট হলেও কখনো ২টো রেজাল্ট তৈরি হবে না
        attemptId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TestAttempt",
            required: true,
            unique: true
        },
        testId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Test",
            required: true,
            index: true
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },
        domain: {
            type: String,
            enum: QUESTION_DOMAIN_VALUES,
            required: true
        },

        totalMarks: { type: Number, required: true, min: 0 },
        obtainedMarks: { type: Number, required: true },
        percentage: { type: Number, default: 0 },
        accuracyPercent: { type: Number, default: 0, min: 0, max: 100 },

        correctCount: { type: Number, default: 0, min: 0 },
        incorrectCount: { type: Number, default: 0, min: 0 },
        unansweredCount: { type: Number, default: 0, min: 0 },
        // বোর্ডের Short/Broad প্রশ্নগুলো এখনো চেক বাকি থাকলে এখানে সংখ্যা থাকবে
        pendingManualCount: { type: Number, default: 0, min: 0 },

        sectionBreakdown: { type: [breakdownItemSchema], default: [] },
        subjectBreakdown: { type: [breakdownItemSchema], default: [] },
        chapterBreakdown: { type: [breakdownItemSchema], default: [] },
        topicBreakdown: { type: [breakdownItemSchema], default: [] },

        pointsAwarded: { type: Number, default: 0, min: 0 },
        evaluatedAt: { type: Date, default: Date.now },
        scoringVersion: { type: String, default: "score-engine-v1" }
    },
    { timestamps: true }
);

resultSchema.index({ userId: 1, domain: 1, evaluatedAt: -1 });

export const Result = mongoose.model("Result", resultSchema);
