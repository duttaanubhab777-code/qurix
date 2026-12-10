import mongoose from "mongoose";
import {
    SCORING_STRATEGIES,
    SCORING_STRATEGY_VALUES
} from "../constants/question.constants.js";

export const markingSchema = new mongoose.Schema(
    {
        positive: {
            type: Number,
            required: true,
            min: 0,
            default: 4
        },
        negative: {
            type: Number,
            required: true,
            min: 0,
            default: 0
        },
        partial: {
            type: Number,
            min: 0,
            default: 0
        },
        strategy: {
            type: String,
            enum: SCORING_STRATEGY_VALUES,
            default: SCORING_STRATEGIES.EXACT_MATCH
        }
    },
    { _id: false }
);
