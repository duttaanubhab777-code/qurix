export const QUESTION_DOMAINS = Object.freeze({
    ACADEMIC: "ACADEMIC",
    NON_ACADEMIC: "NON_ACADEMIC"
});

export const QUESTION_TYPES = Object.freeze({
    SINGLE_CORRECT: "SINGLE_CORRECT",
    MULTIPLE_CORRECT: "MULTIPLE_CORRECT",
    ASSERTION_REASON: "ASSERTION_REASON", // বিবৃতি ও কারণ
    MATRIX_MATCH: "MATRIX_MATCH", // স্তম্ভ মেলানো
    NUMERICAL: "NUMERICAL",
    INTEGER: "INTEGER",
    TRUE_FALSE: "TRUE_FALSE",
    SHORT_ANSWER: "SHORT_ANSWER", // বোর্ডের ১–৩ নম্বরের প্রশ্ন
    LONG_ANSWER: "LONG_ANSWER" // বোর্ডের ৫ নম্বরের Broad প্রশ্ন
});

export const DIFFICULTY_LEVELS = Object.freeze({
    EASY: "EASY",
    MEDIUM: "MEDIUM",
    HARD: "HARD"
});

export const QUESTION_NATURES = Object.freeze({
    CONCEPTUAL: "CONCEPTUAL",
    FORMULA_BASED: "FORMULA_BASED",
    NUMERICAL_HEAVY: "NUMERICAL_HEAVY",
    MEMORY_BASED: "MEMORY_BASED",
    MULTI_CONCEPT: "MULTI_CONCEPT"
});

export const LANGUAGES = Object.freeze({
    EN: "EN",
    BN: "BN"
});

export const ASSET_ROLES = Object.freeze({
    QUESTION_IMAGE: "QUESTION_IMAGE",
    OPTION_IMAGE: "OPTION_IMAGE",
    SOLUTION_IMAGE: "SOLUTION_IMAGE"
});

export const QUESTION_STATUSES = Object.freeze({
    DRAFT: "DRAFT",
    PENDING_REVIEW: "PENDING_REVIEW",
    APPROVED: "APPROVED",
    REJECTED: "REJECTED",
    ARCHIVED: "ARCHIVED"
});

export const SCORING_STRATEGIES = Object.freeze({
    EXACT_MATCH: "EXACT_MATCH",
    NUMERICAL_TOLERANCE: "NUMERICAL_TOLERANCE",
    PARTIAL_PROPORTIONAL: "PARTIAL_PROPORTIONAL", // যেমন WBJEE Category-3
    PARTIAL_PER_OPTION: "PARTIAL_PER_OPTION", // যেমন JEE Advanced
    MANUAL: "MANUAL" // বোর্ডের Short/Broad প্রশ্ন
});

export const EVALUATION_MODES = Object.freeze({
    AUTO: "AUTO",
    SELF_CHECK: "SELF_CHECK",
    MANUAL_REVIEW: "MANUAL_REVIEW"
});

export const QUESTION_DOMAIN_VALUES = Object.values(QUESTION_DOMAINS);
export const QUESTION_TYPE_VALUES = Object.values(QUESTION_TYPES);
export const DIFFICULTY_VALUES = Object.values(DIFFICULTY_LEVELS);
export const QUESTION_NATURE_VALUES = Object.values(QUESTION_NATURES);
export const LANGUAGE_VALUES = Object.values(LANGUAGES);
export const ASSET_ROLE_VALUES = Object.values(ASSET_ROLES);
export const QUESTION_STATUS_VALUES = Object.values(QUESTION_STATUSES);
export const SCORING_STRATEGY_VALUES = Object.values(SCORING_STRATEGIES);
export const EVALUATION_MODE_VALUES = Object.values(EVALUATION_MODES);
