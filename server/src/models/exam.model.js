import mongoose from "mongoose";
import { EXAM_CATEGORY_VALUES } from "../constants/exam.constants.js";
import { EXAM_TYPES, EXAM_TYPE_VALUES } from "../constants/curriculum.constants.js";

const examSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true // e.g. "JEE Main", "WBCHSE Class 12", "WBJEE", "WBBSE Madhyamik"
        },
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true // e.g. "JEE_MAIN", "WBCHSE_12", "NEET_UG"
        },
        category: {
            type: String,
            enum: EXAM_CATEGORY_VALUES,
            required: true
        },
        examType: {
            type: String,
            enum: EXAM_TYPE_VALUES,
            default: EXAM_TYPES.OTHER,
            index: true
        },
        // Optional link to Board for board/school examinations; null for competitive exams (JEE, NEET, WBJEE)
        boardId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Board",
            default: null,
            index: true
        },
        // False for competitive exams so they are never forced into school-board curriculum structures
        isCurriculumBound: {
            type: Boolean,
            default: false
        },
        description: {
            type: String,
            trim: true,
            default: ""
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true
        }
    },
    { timestamps: true }
);

export const Exam = mongoose.models.Exam || mongoose.model("Exam", examSchema);
