export const BLUEPRINT_STATUSES = Object.freeze({
    DRAFT: "DRAFT",
    PUBLISHED: "PUBLISHED",
    ARCHIVED: "ARCHIVED"
});

export const TEST_CREATION_MODES = Object.freeze({
    MANUAL: "MANUAL", // অ্যাডমিন হাতে প্রশ্ন বেছে বানাবে
    AUTO: "AUTO" // ইন্টেলিজেন্ট ইঞ্জিন অটো জেনারেট করবে
});

export const TEST_KINDS = Object.freeze({
    CURATED_PAPER: "CURATED_PAPER", // হাতে বানানো মডেল পেপার
    FULL_SYLLABUS: "FULL_SYLLABUS", // ফুল মক টেস্ট (Blueprint অনুযায়ী)
    PYQ_TEST: "PYQ_TEST", // প্রিভিয়াস ইয়ার টেস্ট
    CHAPTER_WISE: "CHAPTER_WISE", // ১ বা একাধিক সাবজেক্টের চ্যাপ্টার টেস্ট
    TOPIC_WISE: "TOPIC_WISE", // নির্দিষ্ট টপিক টেস্ট
    FUN_QUIZ: "FUN_QUIZ" // Marvel, Anime, Fun GK কুইজ
});

export const FALLBACK_STRATEGIES = Object.freeze({
    STRICT: "STRICT", // প্রশ্ন কম থাকলে এরর দেবে
    RELAX_DIFFICULTY: "RELAX_DIFFICULTY", // আগে difficulty অনুপাত হালকা করবে
    RELAX_REPEAT: "RELAX_REPEAT" // আগে করা প্রশ্ন রিপিট অ্যালাউ করবে
});

export const BLUEPRINT_STATUS_VALUES = Object.values(BLUEPRINT_STATUSES);
export const TEST_CREATION_MODE_VALUES = Object.values(TEST_CREATION_MODES);
export const TEST_KIND_VALUES = Object.values(TEST_KINDS);
export const FALLBACK_STRATEGY_VALUES = Object.values(FALLBACK_STRATEGIES);
