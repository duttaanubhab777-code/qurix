import mongoose from "mongoose";
import {
    QUESTION_DOMAINS,
    QUESTION_DOMAIN_VALUES,
    QUESTION_TYPE_VALUES,
    QUESTION_NATURE_VALUES,
    LANGUAGE_VALUES,
    EVALUATION_MODES,
    EVALUATION_MODE_VALUES
} from "../constants/question.constants.js";
import {
    BLUEPRINT_STATUSES,
    BLUEPRINT_STATUS_VALUES,
    FALLBACK_STRATEGIES,
    FALLBACK_STRATEGY_VALUES
} from "../constants/pattern.constants.js";
import { markingSchema } from "./marking.schema.js";

// হাই-ওয়েটেজ চ্যাপ্টার রুল
const chapterWeightSchema = new mongoose.Schema(
    {
        chapterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Chapter",
            required: true
        },
        minCount: { type: Number, default: 0, min: 0 },
        maxCount: { type: Number, default: null, min: 1 }
    },
    { _id: false }
);

// প্রতিটি সেকশনের নিয়ম (সাবজেক্ট-ওয়াইজ order মেনে চলবে)
const blueprintSectionSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            uppercase: true,
            trim: true // যেমন "PHY_SEC_A", "CHEM_SEC_A", "GROUP_E"
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        order: {
            type: Number,
            default: 0,
            min: 0 // 0 = Physics, 1 = Chemistry, 2 = Math
        },
        questionCount: {
            type: Number,
            required: true,
            min: 1
        },
        attemptLimit: {
            type: Number,
            default: null, // null মানে সবগুলো কম্পালসারি; বোর্ডে "যেকোনো ৫টি" হলে 5
            min: 1
        },
        sectionTimeLimitSec: {
            type: Number,
            default: null
        },

        selectionRules: {
            subjectIds: [
                { type: mongoose.Schema.Types.ObjectId, ref: "Subject" }
            ],
            chapterIds: [
                { type: mongoose.Schema.Types.ObjectId, ref: "Chapter" }
            ],
            questionTypes: {
                type: [String],
                enum: QUESTION_TYPE_VALUES,
                required: true
            },
            natures: {
                type: [String],
                enum: QUESTION_NATURE_VALUES,
                default: []
            },
            marksFilter: {
                type: Number,
                default: null
            },

            // ১. Subject-wise ডিফল্ট ব্যালেন্স: 40% Hard, 40% Medium, 20% Easy
            difficultyMix: {
                easy: { type: Number, default: 20, min: 0, max: 100 },
                medium: { type: Number, default: 40, min: 0, max: 100 },
                hard: { type: Number, default: 40, min: 0, max: 100 }
            },

            // ২. PYQ অনুপাত
            pyqMix: {
                pyqRatio: { type: Number, default: null, min: 0, max: 100 },
                minYear: { type: Number, default: null },
                maxYear: { type: Number, default: null }
            },

            // ৩. চ্যাপ্টার কভারেজ ও ওয়েটেজ
            chapterRules: {
                maxPerChapter: { type: Number, default: null, min: 1 },
                weightages: { type: [chapterWeightSchema], default: [] }
            },

            // ৪. প্যাসেজ কন্ট্রোল (atomicGroup: true মানে প্যাসেজ + তার সব প্রশ্ন একসাথেই আসবে)
            passageRules: {
                allowPassages: { type: Boolean, default: false },
                maxPassages: { type: Number, default: 0, min: 0 },
                atomicGroup: { type: Boolean, default: true }
            }
        },

        marking: {
            type: markingSchema,
            required: true
        },
        evaluationMode: {
            type: String,
            enum: EVALUATION_MODE_VALUES,
            default: EVALUATION_MODES.AUTO
        }
    },
    { _id: false }
);

const blueprintSchema = new mongoose.Schema(
    {
        domain: {
            type: String,
            enum: QUESTION_DOMAIN_VALUES,
            default: QUESTION_DOMAINS.ACADEMIC,
            index: true
        },
        examId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Exam",
            default: null,
            index: true
        },
        curriculumVersionIds: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "CurriculumVersion"
            }
        ],
        examSession: {
            type: String,
            trim: true,
            default: null
        },
        categorySlug: {
            type: String,
            lowercase: true,
            trim: true,
            default: null
        },
        term: {
            type: String,
            trim: true,
            default: null
        },
        classLevels: {
            type: [String],
            default: [],
            index: true
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        code: {
            type: String,
            required: true,
            uppercase: true,
            trim: true
        },
        version: {
            type: Number,
            required: true,
            default: 1,
            min: 1
        },
        status: {
            type: String,
            enum: BLUEPRINT_STATUS_VALUES,
            default: BLUEPRINT_STATUSES.DRAFT,
            index: true
        },
        durationSeconds: {
            type: Number,
            required: true,
            min: 60
        },
        totalMarks: {
            type: Number,
            required: true,
            min: 1
        },
        sections: {
            type: [blueprintSectionSchema],
            required: true,
            validate: {
                validator: arr => Array.isArray(arr) && arr.length > 0,
                message: "Blueprint must have at least one section"
            }
        },

        // ৫. ইন্টেলিজেন্ট অটো-টেস্ট পলিসি
        intelligencePolicy: {
            avoidRecentlyAttemptedDays: { type: Number, default: 30, min: 0 },
            prioritizeWeakTopics: { type: Boolean, default: true },
            mistakeRevisionRatio: { type: Number, default: 0, min: 0, max: 50 },
            fallbackStrategy: {
                type: String,
                enum: FALLBACK_STRATEGY_VALUES,
                default: FALLBACK_STRATEGIES.RELAX_DIFFICULTY
            }
        },

        instructions: {
            supportedLanguages: {
                type: [String],
                enum: LANGUAGE_VALUES,
                default: ["EN"]
            },
            preserveSubjectOrder: { type: Boolean, default: true }, // Physics → Chemistry → Math
            shuffleQuestions: { type: Boolean, default: true }, // শুধু প্রতি সেকশনের ভেতরে শাফেল
            shuffleOptions: { type: Boolean, default: false },
            allowCalculator: { type: Boolean, default: false },
            generalNotes: { type: [String], default: [] }
        },

        publishedAt: { type: Date, default: null },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    { timestamps: true }
);

blueprintSchema.index({ code: 1, version: 1 }, { unique: true });
blueprintSchema.index({ examId: 1, term: 1, status: 1 });

export const Blueprint = mongoose.model("Blueprint", blueprintSchema);
