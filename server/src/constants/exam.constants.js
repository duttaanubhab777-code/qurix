export const EXAM_CATEGORIES = Object.freeze({
    BOARD: "BOARD", // e.g. WBBSE, WBCHSE, CBSE, CISCE
    SCHOOL: "SCHOOL", // e.g. Unit Test, Half-Yearly, Annual, Pre-Board
    COMPETITIVE: "COMPETITIVE", // e.g. JEE Main, JEE Advanced, WBJEE, NEET, Olympiad
    OTHER: "OTHER"
});

export const EXAM_CATEGORY_VALUES = Object.values(EXAM_CATEGORIES);

export const CLASS_LEVELS = Object.freeze(["6", "7", "8", "9", "10", "11", "12"]);
