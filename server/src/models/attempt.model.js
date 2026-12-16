import mongoose from "mongoose";
import {
    ATTEMPT_STATES,
    ATTEMPT_STATE_VALUES
} from "../constants/status.constants.js";

const responseSchema = new mongoose.Schema(
    {
        questionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Question",
            required: true
        },
        sectionKey: {
            type: String,
            required: true,
            uppercase: true,
            trim: true
        },
        selectedOptions: {
            type: [String],
            default: []
        },
        numericalAnswer: {
            type: Number,
            default: null
        },
        textAnswer: {
            type: String,
            trim: true,
            default: null
        },
        answerSheetUrls: {
            type: [String],
            default: []
        },
        manualMarksAwarded: {
            type: Number,
            default: null,
            min: 0
        },
        markedForReview: {
            type: Boolean,
            default: false
        },
        timeSpentSec: {
            type: Number,
            default: 0,
            min: 0
        },
        seq: {
            type: Number,
            default: 0,
            min: 0
        },
        clientUpdatedAt: {
            type: Date,
            default: null
        },
        answeredAt: {
            type: Date,
            default: null
        }
    },
    { _id: false }
);

const attemptSchema = new mongoose.Schema(
    {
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
        platform: {
            type: String,
            enum: ["WEB", "ANDROID_APP", "PWA"],
            default: "WEB"
        },
        attemptNumber: {
            type: Number,
            default: 1,
            min: 1
        },
        state: {
            type: String,
            enum: ATTEMPT_STATE_VALUES,
            default: ATTEMPT_STATES.IN_PROGRESS,
            index: true
        },
        startedAt: {
            type: Date,
            required: true,
            default: Date.now
        },
        expiresAt: {
            type: Date,
            required: true
        },
        submittedAt: {
            type: Date,
            default: null
        },
        totalTimeSpentSec: {
            type: Number,
            default: 0,
            min: 0
        },
        proctoring: {
            tabSwitchCount: { type: Number, default: 0, min: 0 },
            fullscreenExitCount: { type: Number, default: 0, min: 0 },
            windowBlurCount: { type: Number, default: 0, min: 0 },
            screenshotAttemptCount: { type: Number, default: 0, min: 0 },
            splitScreenCount: { type: Number, default: 0, min: 0 },
            floatingWindowCount: { type: Number, default: 0, min: 0 },
            callOrBackgroundCount: { type: Number, default: 0, min: 0 },
            autoSubmittedReason: { type: String, trim: true, default: "" },
            isDisqualifiedFromPoints: { type: Boolean, default: false }
        },
        sectionStartedAt: {
            type: Map,
            of: Date,
            default: {}
        },
        responses: {
            type: [responseSchema],
            default: []
        },
        scoringVersion: {
            type: String,
            default: "score-engine-v2"
        }
    },
    { timestamps: true }
);

attemptSchema.index(
    { userId: 1, testId: 1, attemptNumber: 1 },
    { unique: true }
);
attemptSchema.index({ userId: 1, createdAt: -1 });
attemptSchema.index({ userId: 1, state: 1, expiresAt: 1 });
attemptSchema.index({ state: 1, expiresAt: 1 });

export const TestAttempt = mongoose.model("TestAttempt", attemptSchema);
