import mongoose from "mongoose";
import {
    QUESTION_DOMAINS,
    QUESTION_DOMAIN_VALUES,
    QUESTION_TYPE_VALUES,
    DIFFICULTY_VALUES,
    LANGUAGES,
    LANGUAGE_VALUES,
    EVALUATION_MODES,
    EVALUATION_MODE_VALUES
} from "../constants/question.constants.js";
import {
    BLUEPRINT_STATUSES,
    BLUEPRINT_STATUS_VALUES,
    TEST_CREATION_MODES,
    TEST_CREATION_MODE_VALUES,
    TEST_KINDS,
    TEST_KIND_VALUES
} from "../constants/pattern.constants.js";
import { contentSchema, optionalContentSchema } from "./content.schema.js";
import { markingSchema } from "./marking.schema.js";

// টেস্টের ভেতরের প্রতিটি সেকশনের স্ন্যাপশট (সাবজেক্ট অর্ডার ধরে রাখবে)
const testSectionSchema = new mongoose.Schema(
    {
        key: { type: String, required: true, uppercase: true, trim: true },
        title: { type: String, required: true, trim: true },
        order: { type: Number, default: 0, min: 0 },
        attemptLimit: { type: Number, default: null },
        sectionTimeLimitSec: { type: Number, default: null },
        evaluationMode: {
            type: String,
            enum: EVALUATION_MODE_VALUES,
            default: EVALUATION_MODES.AUTO
        }
    },
    { _id: false }
);

// টেস্টে ব্যবহৃত প্যাসেজগুলোর স্ন্যাপশট
const passageSnapshotSchema = new mongoose.Schema(
    {
        passageId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Passage",
            required: true
        },
        title: { type: String, default: "" },
        contentSnapshot: { type: contentSchema, required: true }
    },
    { _id: false }
);

// প্রতিটি প্রশ্নের সম্পূর্ণ স্ন্যাপশট
const questionSnapshotSchema = new mongoose.Schema(
    {
        position: { type: Number, required: true, min: 1 },
        sectionKey: {
            type: String,
            required: true,
            uppercase: true,
            trim: true
        },
        questionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Question",
            required: true
        },
        questionVersion: { type: Number, default: 1 },
        passageId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Passage",
            default: null
        },

        type: { type: String, enum: QUESTION_TYPE_VALUES, required: true },
        difficulty: { type: String, enum: DIFFICULTY_VALUES, required: true },

        // Analytics ও Breakdown-এর জন্য রেফারেন্স
        subjectId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            default: null
        },
        chapterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Chapter",
            default: null
        },
        topicSlug: { type: String, default: null },
        curriculumMappingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "QuestionCurriculumMapping",
            default: null
        },

        numericConfig: {
            allowDecimal: { type: Boolean, default: false },
            decimalPlaces: { type: Number, default: 0 },
            allowNegative: { type: Boolean, default: false }
        },

        contentSnapshot: { type: contentSchema, required: true },
        optionsSnapshot: [
            {
                _id: false,
                key: { type: String, required: true },
                content: { type: contentSchema, required: true }
            }
        ],
        marksSnapshot: { type: markingSchema, required: true },
        sourceSnapshot: {
            isPyq: { type: Boolean, default: false },
            examCode: { type: String, default: null },
            year: { type: Number, default: null },
            shift: { type: String, default: null },
            reference: { type: String, default: "" }
        },

        // সার্ভার-অনলি: লাইভ টেস্টে কখনো ফ্রন্টএন্ডে যাবে না
        answerSnapshot: {
            type: mongoose.Schema.Types.Mixed,
            select: false
        },
        solutionSnapshot: {
            type: new mongoose.Schema(
                {
                    hint: { type: String, default: "" },
                    content: {
                        type: optionalContentSchema,
                        default: () => ({})
                    }
                },
                { _id: false }
            ),
            select: false
        }
    },
    { _id: false }
);

const testSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            trim: true
        },
        domain: {
            type: String,
            enum: QUESTION_DOMAIN_VALUES,
            default: QUESTION_DOMAINS.ACADEMIC,
            index: true
        },
        creationMode: {
            type: String,
            enum: TEST_CREATION_MODE_VALUES,
            default: TEST_CREATION_MODES.AUTO
        },
        testKind: {
            type: String,
            enum: TEST_KIND_VALUES,
            default: TEST_KINDS.CHAPTER_WISE,
            index: true
        },
        language: {
            type: String,
            enum: LANGUAGE_VALUES,
            default: LANGUAGES.EN
        },
        blueprintId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Blueprint",
            default: null
        },
        blueprintVersion: {
            type: Number,
            default: null
        },

        // কোন ফিল্টার দিয়ে অটো-টেস্ট জেনারেট হয়েছে (ইতিহাস ও রি-জেনারেশনের জন্য)
        filters: {
            examId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Exam",
                default: null
            },
            boardId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Board",
                default: null
            },
            classId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "GradeClass",
                default: null
            },
            academicSessionId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "AcademicSession",
                default: null
            },
            curriculumVersionId: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "CurriculumVersion",
                default: null
            },
            curriculumSubjectIds: [
                { type: mongoose.Schema.Types.ObjectId, ref: "CurriculumSubject" }
            ],
            curriculumChapterIds: [
                { type: mongoose.Schema.Types.ObjectId, ref: "CurriculumChapter" }
            ],
            subjectIds: [
                { type: mongoose.Schema.Types.ObjectId, ref: "Subject" }
            ],
            chapterIds: [
                { type: mongoose.Schema.Types.ObjectId, ref: "Chapter" }
            ],
            topicSlugs: { type: [String], default: [] },
            categorySlug: { type: String, default: null }, // যেমন "marvel-comics"
            categorySlugs: { type: [String], default: [] },
            classLevels: { type: [String], default: [] },
            isPyq: { type: Boolean, default: null },
            years: { type: [Number], default: [] }
        },

        sections: {
            type: [testSectionSchema],
            default: []
        },
        passageSnapshots: {
            type: [passageSnapshotSchema],
            default: []
        },
        questionSnapshots: {
            type: [questionSnapshotSchema],
            required: true,
            validate: {
                validator: arr => Array.isArray(arr) && arr.length > 0,
                message: "Test must contain at least one question"
            }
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
        // Admin বানানো মডেল পেপার সবার জন্য true; স্টুডেন্টের নিজস্ব প্র্যাকটিস টেস্ট false
        isPublic: {
            type: Boolean,
            default: false,
            index: true
        },
        status: {
            type: String,
            enum: BLUEPRINT_STATUS_VALUES,
            default: BLUEPRINT_STATUSES.PUBLISHED,
            index: true
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        }
    },
    { timestamps: true }
);

testSchema.index({ domain: 1, testKind: 1, isPublic: 1, status: 1 });
testSchema.index({ createdBy: 1, createdAt: -1 });

export const Test = mongoose.model("Test", testSchema);
