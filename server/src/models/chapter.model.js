import mongoose from "mongoose";

const topicSubSchema = new mongoose.Schema(
    {
        title: { type: String, required: true, trim: true }, // যেমন "Gauss Law"
        slug: { type: String, required: true, lowercase: true, trim: true } // যেমন "gauss-law"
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
            trim: true // যেমন "Electrostatics"
        },
        slug: {
            type: String,
            required: true,
            lowercase: true,
            trim: true // যেমন "electrostatics"
        },
        classLevels: {
            type: [String],
            default: [] // যেমন ["12"], ["11", "12"], বা শুধু কুইজ ইউজার হলে []
        },
        term: {
            type: String,
            trim: true,
            default: null // WBCHSE-র জন্য "SEM_1".."SEM_4", না থাকলে null
        },
        order: {
            type: Number,
            default: 0,
            min: 0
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

// একই সাবজেক্টের ভেতর একই slug দুবার হতে পারবে না
chapterSchema.index({ subjectId: 1, slug: 1 }, { unique: true });
chapterSchema.index({ subjectId: 1, classLevel: 1, term: 1, order: 1 });

export const Chapter = mongoose.model("Chapter", chapterSchema);
