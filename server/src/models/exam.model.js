import mongoose from "mongoose";
import { EXAM_CATEGORY_VALUES } from "../constants/exam.constants.js";

const examSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true // যেমন "JEE Main", "WBCHSE Class 12", "WBJEE"
        },
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true // যেমন "JEE_MAIN", "WBCHSE_12", "NEET_UG"
        },
        category: {
            type: String,
            enum: EXAM_CATEGORY_VALUES,
            required: true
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

export const Exam = mongoose.model("Exam", examSchema);
