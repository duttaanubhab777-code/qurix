import mongoose from "mongoose";
import {
    QUESTION_DOMAINS,
    QUESTION_TYPE_VALUES,
    DIFFICULTY_LEVELS,
    DIFFICULTY_VALUES,
    QUESTION_NATURE_VALUES,
    LANGUAGES,
    LANGUAGE_VALUES,
    QUESTION_STATUSES,
    QUESTION_STATUS_VALUES
} from "../constants/question.constants.js";
import { contentSchema, optionalContentSchema } from "./content.schema.js";
import { markingSchema } from "./marking.schema.js";

// প্রতিটি অপশন (A, B, C, D) — টেক্সট, LaTeX এবং ছবি সব সাপোর্ট করবে
const optionSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            uppercase: true,
            trim: true // "A", "B", "C", "D"
        },
        content: {
            type: contentSchema,
            required: true
        }
    },
    { _id: false }
);

// সব প্রশ্নের কমন Base Schema
const baseQuestionSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            enum: QUESTION_TYPE_VALUES,
            required: true,
            index: true
        },
        difficulty: {
            type: String,
            enum: DIFFICULTY_VALUES,
            default: DIFFICULTY_LEVELS.MEDIUM,
            index: true
        },
        nature: {
            type: String,
            enum: QUESTION_NATURE_VALUES,
            default: null
        },
        language: {
            type: String,
            enum: LANGUAGE_VALUES,
            default: LANGUAGES.EN,
            index: true
        },
        // একই প্রশ্নের EN ও BN ভার্সন লিংক করার জন্য একই ID
        translationGroupId: {
            type: String,
            trim: true,
            default: null,
            index: true
        },
        // প্যাসেজ/কম্প্রিহেনশন প্রশ্নের জন্য অপশনাল গ্রুপ ID
        passageId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Passage",
            default: null,
            index: true
        },
        passageOrder: {
            type: Number,
            default: null,
            min: 1
        },
        topicSlug: {
            type: String,
            lowercase: true,
            trim: true,
            default: null, // টপিক-ওয়াইজ টেস্টের জন্য, যেমন "gauss-law"
            index: true
        },
        tags: {
            type: [String],
            default: [],
            index: true
        },
        estimatedTimeSec: {
            type: Number,
            default: 60,
            min: 5
        },

        // মূল প্রশ্ন (টেক্সট + LaTeX + ছবি)
        content: {
            type: contentSchema,
            required: true
        },
        // MCQ / Assertion-Reason / Matrix Match-এ অপশন থাকবে; Numerical / Broad-এ খালি []
        options: {
            type: [optionSchema],
            default: []
        },
        // শুধু NUMERICAL / INTEGER প্রশ্নের ইনপুট কনফিগ (ফ্রন্টএন্ডে কীবোর্ড কন্ট্রোল করার জন্য)
        numericConfig: {
            allowDecimal: { type: Boolean, default: false }, // বাই ডিফল্ট OFF
            decimalPlaces: { type: Number, default: 0, min: 0, max: 4 },
            allowNegative: { type: Boolean, default: false }
        },

        // উত্তর (select: false — লাইভ টেস্টে কখনো স্টুডেন্টকে পাঠানো হবে না)
        answer: {
            type: new mongoose.Schema(
                {
                    correctOptions: { type: [String], default: [] }, // ["A"] বা ["A", "C"]
                    numericValue: { type: Number, default: null },
                    numericRange: {
                        min: { type: Number, default: null },
                        max: { type: Number, default: null }
                    },
                    tolerance: { type: Number, default: null },
                    unit: { type: String, trim: true, default: null },
                    textAnswer: { type: String, trim: true, default: null } // Fill in the blank / Short answer
                },
                { _id: false }
            ),
            select: false
        },

        // ডিফল্ট মার্কিং (মক টেস্টে Blueprint-এর মার্কিং প্রাধান্য পাবে)
        marks: {
            type: markingSchema,
            default: () => ({})
        },

        // সলিউশন ও হিন্ট (select: false)
        solution: {
            type: new mongoose.Schema(
                {
                    hint: { type: String, trim: true, default: "" },
                    content: {
                        type: optionalContentSchema,
                        default: () => ({})
                    }
                },
                { _id: false }
            ),
            select: false
        },

        // অ্যাডমিন রিভিউ ও ভার্সনিং
        status: {
            type: String,
            enum: QUESTION_STATUS_VALUES,
            default: QUESTION_STATUSES.DRAFT,
            index: true
        },
        version: {
            type: Number,
            default: 1,
            min: 1
        },
        revisions: {
            type: [
                {
                    version: { type: Number, required: true },
                    editedAt: { type: Date, default: Date.now },
                    editedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
                    status: { type: String, default: "" },
                    difficulty: { type: String, default: "" },
                    text: { type: String, default: "" },
                    reviewNotes: { type: String, default: "" }
                }
            ],
            default: []
        },
        contentHash: {
            type: String,
            default: null,
            index: true // ডুপ্লিকেট প্রশ্ন ধরার জন্য
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },
        reviewedAt: {
            type: Date,
            default: null
        },
        reviewNotes: {
            type: String,
            trim: true,
            default: ""
        },

        // লাইভ অ্যানালিটিক্স স্ট্যাটস
        stats: {
            attemptCount: { type: Number, default: 0, min: 0 },
            correctCount: { type: Number, default: 0, min: 0 },
            avgTimeSec: { type: Number, default: 0, min: 0 }
        }
    },
    {
        discriminatorKey: "domain",
        timestamps: true
    }
);

// B3: Compound indexes for fast listQuestions pagination & asset ref-counting
baseQuestionSchema.index({ status: 1, domain: 1, createdAt: -1, _id: -1 });
baseQuestionSchema.index({ createdAt: -1, _id: -1 });
baseQuestionSchema.index({ status: 1, type: 1, difficulty: 1, createdAt: -1 });
baseQuestionSchema.index({ "content.assets.publicId": 1 }, { sparse: true });
baseQuestionSchema.index({ "options.content.assets.publicId": 1 }, { sparse: true });
baseQuestionSchema.index({ "solution.content.assets.publicId": 1 }, { sparse: true });

export const Question = mongoose.model("Question", baseQuestionSchema);

// ১. ACADEMIC Discriminator (Board, JEE, WBJEE, NEET, Exam GK)
const academicQuestionSchema = new mongoose.Schema({
    subjectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Subject",
        required: true,
        index: true
    },
    chapterId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Chapter",
        required: true,
        index: true
    },
    academic: {
        classLevels: { type: [String], default: [] }, // যেমন ["12"] বা ["11", "12"]
        boardIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Exam" }],
        examIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Exam" }],
        term: { type: String, trim: true, default: null } // WBCHSE "SEM_1".."SEM_4" বা null
    },
    source: {
        isPyq: { type: Boolean, default: false, index: true },
        examCode: { type: String, uppercase: true, trim: true, default: null },
        year: { type: Number, default: null },
        shift: { type: String, trim: true, default: null },
        reference: { type: String, trim: true, default: "" }
    }
});

academicQuestionSchema.index({
    status: 1,
    subjectId: 1,
    chapterId: 1,
    language: 1,
    difficulty: 1
});
academicQuestionSchema.index({
    status: 1,
    "academic.examIds": 1,
    type: 1,
    language: 1
});
academicQuestionSchema.index({
    status: 1,
    "source.isPyq": 1,
    "source.examCode": 1,
    "source.year": -1
});

export const AcademicQuestion = Question.discriminator(
    QUESTION_DOMAINS.ACADEMIC,
    academicQuestionSchema
);

// ২. NON_ACADEMIC Discriminator (Marvel Comics, Anime, Cricket, Fun GK, Trivia)
const nonAcademicQuestionSchema = new mongoose.Schema({
    categorySlug: {
        type: String,
        required: true,
        lowercase: true,
        trim: true, // যেমন "marvel-comics", "anime", "fun-gk"
        index: true
    },
    metadata: {
        type: Map,
        of: String,
        default: {} // যেকোনো এক্সট্রা ট্যাগ, যেমন { universe: "Earth-616" }
    }
});

nonAcademicQuestionSchema.index({
    status: 1,
    categorySlug: 1,
    difficulty: 1,
    language: 1
});

export const NonAcademicQuestion = Question.discriminator(
    QUESTION_DOMAINS.NON_ACADEMIC,
    nonAcademicQuestionSchema
);
