import mongoose from "mongoose";
import { LANGUAGES, LANGUAGE_VALUES } from "../constants/question.constants.js";
import { contentSchema } from "./content.schema.js";

const passageSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            trim: true,
            default: "" // যেমন "Paragraph for Q.1 to Q.3"
        },
        language: {
            type: String,
            enum: LANGUAGE_VALUES,
            default: LANGUAGES.EN
        },
        translationGroupId: {
            type: String,
            trim: true,
            default: null,
            index: true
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

export const Passage = mongoose.model("Passage", passageSchema);
