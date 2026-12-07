import mongoose from "mongoose";
import {
    DIFFICULTY_LEVELS,
    DIFFICULTY_VALUES,
    LANGUAGES,
    LANGUAGE_VALUES
} from "../constants/question.constants.js";
import { contentSchema } from "./content.schema.js";

const passageSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            trim: true,
            default: "" // যেমন "Paragraph: Electromagnetic Induction"
        },
        difficulty: {
            type: String,
            enum: DIFFICULTY_VALUES,
            default: DIFFICULTY_LEVELS.MEDIUM,
            index: true
        },
        language: {
            type: String,
            enum: LANGUAGE_VALUES,
            default: LANGUAGES.EN,
            index: true
        },
        translationGroupId: {
            type: String,
            trim: true,
            default: null,
            index: true
        },
        subjectId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            default: null,
            index: true
        },
        chapterId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Chapter",
            default: null,
            index: true
        },
        tags: {
            type: [String],
            default: [],
            index: true
        },
        // এই প্যাসেজের আন্ডারে মোট কয়টি Approved প্রশ্ন আছে (ইঞ্জিন যেন খালি প্যাসেজ কখনো না তোলে)
        questionCount: {
            type: Number,
            default: 0,
            min: 0
        },
        // প্যাসেজের মূল লেখা + LaTeX + ডায়াগ্রাম ছবি
        content: {
            type: contentSchema,
            required: true
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    { timestamps: true }
);

passageSchema.index({ subjectId: 1, chapterId: 1, difficulty: 1, language: 1 });

export const Passage = mongoose.model("Passage", passageSchema);
