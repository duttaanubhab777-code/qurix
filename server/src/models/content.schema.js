import mongoose from "mongoose";
import {
    ASSET_ROLES,
    ASSET_ROLE_VALUES
} from "../constants/question.constants.js";

export const assetSchema = new mongoose.Schema(
    {
        publicId: {
            type: String,
            required: true,
            trim: true
        },
        secureUrl: {
            type: String,
            required: true,
            trim: true
        },
        role: {
            type: String,
            enum: ASSET_ROLE_VALUES,
            default: ASSET_ROLES.QUESTION_IMAGE
        },
        order: {
            type: Number,
            default: 0,
            min: 0
        },
        width: { type: Number, default: null },
        height: { type: Number, default: null },
        altText: {
            type: String,
            trim: true,
            default: ""
        },
        sha256: {
            type: String,
            trim: true,
            lowercase: true,
            default: null
        },
        phash: {
            type: String,
            trim: true,
            lowercase: true,
            default: null
        },
        ocrText: {
            type: String,
            trim: true,
            default: ""
        }
    },
    { _id: false }
);

export const createContentSchema = ({ requireNonEmpty = true } = {}) => {
    const schema = new mongoose.Schema(
        {
            text: {
                type: String,
                trim: true,
                default: ""
            },
            assets: {
                type: [assetSchema],
                default: []
            }
        },
        { _id: false }
    );

    if (requireNonEmpty) {
        schema.pre("validate", function () {
            const hasText = Boolean(this.text && this.text.trim().length > 0);
            const hasAssets =
                Array.isArray(this.assets) && this.assets.length > 0;

            if (!hasText && !hasAssets) {
                this.invalidate(
                    "text",
                    "Content must include either non-empty text or at least one image asset."
                );
            }
        });
    }

    return schema;
};

export const contentSchema = createContentSchema({ requireNonEmpty: true });
export const optionalContentSchema = createContentSchema({
    requireNonEmpty: false
});
