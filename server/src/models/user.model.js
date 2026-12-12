import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
    ROLES,
    ROLE_VALUES,
    USER_STATUSES,
    USER_STATUS_VALUES
} from "../constants/roles.constants.js";

const normalizePhone = value => {
    if (!value) return null;
    const cleaned = String(value).replace(/[\s\-()]/g, "");

    if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
    if (/^0[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned.slice(1)}`;
    if (/^91[6-9]\d{9}$/.test(cleaned)) return `+${cleaned}`;
    if (/^\+91[6-9]\d{9}$/.test(cleaned)) return cleaned;

    return cleaned;
};

const formatIST = (date = new Date()) =>
    new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
    }).format(date) + " IST";

const loginHistorySchema = new mongoose.Schema(
    {
        ip: { type: String, required: true, trim: true },
        userAgent: { type: String, default: "" },
        loggedInAt: { type: Date, default: Date.now },
        loggedInAtIST: { type: String, default: () => formatIST() }
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 80
        },
        username: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            minlength: 3,
            maxlength: 30,
            match: /^[a-z0-9_]+$/
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },
        phone: {
            type: String,
            default: null,
            set: normalizePhone,
            validate: {
                validator: v => v === null || /^\+91[6-9]\d{9}$/.test(v),
                message: "Please enter a valid 10-digit Indian phone number"
            }
        },
        passwordHash: {
            type: String,
            required: true,
            select: false
        },
        isEmailVerified: {
            type: Boolean,
            default: false
        },
        role: {
            type: String,
            enum: ROLE_VALUES,
            default: ROLES.STUDENT
        },
        status: {
            type: String,
            enum: USER_STATUS_VALUES,
            default: USER_STATUSES.ACTIVE
        },
        avatarUrl: {
            type: String,
            default: null
        },
        classLevels: {
            type: [String],
            default: [] // যেমন ["12"], ["11", "12"], বা []
        },
        targetExamIds: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Exam"
            }
        ],

        // ৩টা লিডারবোর্ডের (Total, Academic, Non-Academic) পয়েন্ট ও স্ট্রিক
        gamification: {
            totalPoints: { type: Number, default: 0, min: 0 },
            academicPoints: { type: Number, default: 0, min: 0 },
            nonAcademicPoints: { type: Number, default: 0, min: 0 },
            weeklyPoints: { type: Number, default: 0, min: 0 },
            level: { type: Number, default: 1, min: 1 },
            currentStreak: { type: Number, default: 0, min: 0 },
            longestStreak: { type: Number, default: 0, min: 0 },
            lastActivityDate: { type: Date, default: null }
        },

        // শেষ ২০টি লগইন IP ও IST সময় (auth.service.js থেকে $slice: -20 দিয়ে আপডেট হবে)
        loginHistory: {
            type: [loginHistorySchema],
            default: [],
            select: false
        }
    },
    { timestamps: true }
);

// লিডারবোর্ড ইনডেক্সগুলো
userSchema.index({ "gamification.totalPoints": -1 });
userSchema.index({ "gamification.academicPoints": -1 });
userSchema.index({ "gamification.nonAcademicPoints": -1 });
userSchema.index({ "gamification.weeklyPoints": -1 });

// পাসওয়ার্ড হ্যাশ (আগে থেকেই bcrypt হ্যাশ থাকলে ডাবল-হ্যাশ স্কিপ করবে)
userSchema.pre("save", async function () {
    if (!this.isModified("passwordHash")) return;
    if (/^\$2[aby]\$\d{2}\$/.test(this.passwordHash)) return;
    this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
});

userSchema.methods.comparePassword = function (plainPassword) {
    return bcrypt.compare(plainPassword, this.passwordHash);
};

userSchema.methods.generateAccessToken = function () {
    return jwt.sign(
        {
            sub: this._id.toString(),
            username: this.username,
            role: this.role
        },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "2h" }
    );
};

userSchema.methods.generateRefreshToken = function () {
    return jwt.sign(
        {
            sub: this._id.toString()
        },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "30d" }
    );
};

export const User = mongoose.model("User", userSchema);
