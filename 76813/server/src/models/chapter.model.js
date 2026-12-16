import mongoose from "mongoose";

const topicSubSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true }, // e.g. "Gauss Law"
        slug: { type: String, required: true, lowercase: true, trim: true } // e.g. "gauss-law"
    },
    { _id: false }
);

const chapterSchema = new mongoose.Schema(
    {
        subjectId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            required: true,
            index: true
        },
        title: {
            type: String,
            required: true,
            trim: true // e.g. "Electrostatics"
        },
        slug: {
            type: String,
            required: true,
            lowercase: true,
            trim: true // e.g. "electrostatics"
        },
        classLevels: {
            type: [String],
            default: []
        },
        term: {
            type: String,
            trim: true,
            default: null // WBCHSE "SEM_1".."SEM_4" or null
        },
        order: {
            type: Number,
            default: 0,
            min: 0
        },
        aliases: {
            type: [String],
            default: []
        },
        topics: {
            type: [topicSubSchema],
            default: []
        },
        isActive: {
            type: Boolean,
            default: true
        }
    },
    { timestamps: true }
);

chapterSchema.index({ subjectId: 1, slug: 1 }, { unique: true });
// B4: Fixed field name classLevel -> classLevels
chapterSchema.index({ subjectId: 1, classLevels: 1, term: 1, order: 1 });

export const Chapter = mongoose.model("Chapter", chapterSchema);
