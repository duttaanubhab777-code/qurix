/**
 * Exam Profiles & Adaptive Studio Configuration
 * -------------------------------------------------------------------
 * প্রতিটি পরীক্ষার (JEE Main, JEE Advanced, WBJEE, NEET, WBCHSE Sem 1-4,
 * CBSE 12, Non-Academic) জন্য আলাদা স্ট্রাকচার্ড ইন্টারফেস, সিলেবাস ফিল্টার,
 * প্রশ্নের ধরন ও ১-ট্যাপ মার্কিং প্রিসেট।
 */

export const TYPE_META = {
  SINGLE_CORRECT: {
    label: "Single Correct (MCQ)",
    short: "MCQ",
    hint: "Exactly 1 option is correct.",
  },
  MULTIPLE_CORRECT: {
    label: "Multiple Correct (MSQ)",
    short: "MSQ",
    hint: "One or more options can be correct (supports partial marking).",
  },
  ASSERTION_REASON: {
    label: "Assertion & Reason",
    short: "A & R",
    hint: "Statement A & Reason R with standard 4-choice explanation.",
  },
  MATRIX_MATCH: {
    label: "Matrix / Column Match",
    short: "Matrix",
    hint: "Match Column I with Column II.",
  },
  NUMERICAL: {
    label: "Numerical Value",
    short: "Numerical",
    hint: "Decimal or exact number with optional ± tolerance or range.",
  },
  INTEGER: {
    label: "Integer Type",
    short: "Integer",
    hint: "Exact whole-number answer (0–9 or any integer).",
  },
  TRUE_FALSE: {
    label: "True / False",
    short: "True/False",
    hint: "Simple 2-choice verification.",
  },
  SHORT_ANSWER: {
    label: "Short Answer",
    short: "Short",
    hint: "2–3 marks written answer with manual grading.",
  },
  LONG_ANSWER: {
    label: "Long / Broad Answer",
    short: "Long",
    hint: "4–5+ marks detailed derivation or essay with manual grading.",
  },
};

export const TINT_CLASSES = {
  blue: {
    active: "border-blue-600 bg-gradient-to-b from-blue-600 to-blue-700 text-white",
    soft: "border border-blue-200/80 bg-blue-50/75 text-blue-900",
    pill: "bg-blue-100 text-blue-800",
  },
  indigo: {
    active: "border-indigo-600 bg-gradient-to-b from-indigo-600 to-indigo-700 text-white",
    soft: "border border-indigo-200/80 bg-indigo-50/75 text-indigo-900",
    pill: "bg-indigo-100 text-indigo-800",
  },
  teal: {
    active: "border-teal-600 bg-gradient-to-b from-teal-600 to-teal-700 text-white",
    soft: "border border-teal-200/80 bg-teal-50/75 text-teal-900",
    pill: "bg-teal-100 text-teal-800",
  },
  emerald: {
    active: "border-emerald-600 bg-gradient-to-b from-emerald-600 to-emerald-700 text-white",
    soft: "border border-emerald-200/80 bg-emerald-50/75 text-emerald-900",
    pill: "bg-emerald-100 text-emerald-800",
  },
  sky: {
    active: "border-sky-600 bg-gradient-to-b from-sky-600 to-sky-700 text-white",
    soft: "border border-sky-200/80 bg-sky-50/75 text-sky-900",
    pill: "bg-sky-100 text-sky-800",
  },
  amber: {
    active: "border-amber-600 bg-gradient-to-b from-amber-500 to-amber-600 text-white",
    soft: "border border-amber-200/80 bg-amber-50/80 text-amber-950",
    pill: "bg-amber-100 text-amber-900",
  },
  fuchsia: {
    active: "border-fuchsia-600 bg-gradient-to-b from-fuchsia-600 to-purple-600 text-white",
    soft: "border border-fuchsia-200/80 bg-fuchsia-50/75 text-fuchsia-950",
    pill: "bg-fuchsia-100 text-fuchsia-800",
  },
};

export const FUN_CATEGORIES = [
  { value: "marvel-studios", label: "MARVEL STUDIOS" },
  { value: "pop-culture-fun", label: "Pop Culture & Fun" },
  { value: "general-knowledge", label: "General Knowledge" },
  { value: "science-tech", label: "Science & Tech" },
  { value: "sports-trivia", label: "Sports & Cricket" },
  { value: "movies-music", label: "Movies & Music" },
  { value: "puzzles-riddles", label: "Puzzles & Riddles" },
  { value: "history-geo", label: "History & World" },
];

export const EXAM_PROFILES = [
  {
    id: "JEE_MAIN",
    label: "JEE Main",
    group: "Competitive",
    domain: "ACADEMIC",
    tint: "blue",
    tagline:
      "Physics, Chemistry & Maths • Section A Single Correct (+4/-1) & Section B Numerical (+4/-1)",
    classLevels: ["11", "12"],
    term: "",
    subjectCodes: ["PHY", "CHEM", "MATH"],
    examCodes: ["JEE_MAIN"],
    pyqExam: "JEE_MAIN",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "NUMERICAL", "INTEGER", "ASSERTION_REASON"],
    presets: [
      {
        label: "Sec A: MCQ (+4 / -1)",
        type: "SINGLE_CORRECT",
        positive: 4,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 120,
      },
      {
        label: "Sec B: Numerical (+4 / -1)",
        type: "NUMERICAL",
        positive: 4,
        negative: 1,
        partial: 0,
        strategy: "NUMERICAL_TOLERANCE",
        timeSec: 150,
      },
      {
        label: "Assertion-Reason (+4 / -1)",
        type: "ASSERTION_REASON",
        positive: 4,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 120,
      },
    ],
  },
  {
    id: "JEE_ADV",
    label: "JEE Advanced",
    group: "Competitive",
    domain: "ACADEMIC",
    tint: "indigo",
    tagline:
      "IIT-JEE Pattern • Multi-Correct (+4/-2 with +1 partial), Single Correct, Integer, Numerical & Matrix Match",
    classLevels: ["11", "12"],
    term: "",
    subjectCodes: ["PHY", "CHEM", "MATH"],
    examCodes: ["JEE_ADV"],
    pyqExam: "JEE_ADV",
    defaultType: "MULTIPLE_CORRECT",
    types: [
      "MULTIPLE_CORRECT",
      "SINGLE_CORRECT",
      "INTEGER",
      "NUMERICAL",
      "MATRIX_MATCH",
      "ASSERTION_REASON",
    ],
    presets: [
      {
        label: "Multi-Correct (+4 / -2 / +1)",
        type: "MULTIPLE_CORRECT",
        positive: 4,
        negative: 2,
        partial: 1,
        strategy: "PARTIAL_PER_OPTION",
        timeSec: 180,
      },
      {
        label: "Single Correct (+3 / -1)",
        type: "SINGLE_CORRECT",
        positive: 3,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 150,
      },
      {
        label: "Non-Neg Integer (+4 / 0)",
        type: "INTEGER",
        positive: 4,
        negative: 0,
        partial: 0,
        strategy: "NUMERICAL_TOLERANCE",
        timeSec: 180,
      },
      {
        label: "Decimal Numerical (+3 / 0)",
        type: "NUMERICAL",
        positive: 3,
        negative: 0,
        partial: 0,
        strategy: "NUMERICAL_TOLERANCE",
        timeSec: 180,
      },
      {
        label: "Matrix Match (+3 / -1)",
        type: "MATRIX_MATCH",
        positive: 3,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 180,
      },
    ],
  },
  {
    id: "WBJEE",
    label: "WBJEE",
    group: "Competitive",
    domain: "ACADEMIC",
    tint: "teal",
    tagline:
      "Category-1 (+1/-0.25), Category-2 (+2/-0.5) & Category-3 Multi-Correct (+2/0 Proportional Partial)",
    classLevels: ["11", "12"],
    term: "",
    subjectCodes: ["PHY", "CHEM", "MATH"],
    examCodes: ["WBJEE"],
    pyqExam: "WBJEE",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "MULTIPLE_CORRECT"],
    presets: [
      {
        label: "Cat-1 MCQ (+1 / -0.25)",
        type: "SINGLE_CORRECT",
        positive: 1,
        negative: 0.25,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 75,
      },
      {
        label: "Cat-2 MCQ (+2 / -0.5)",
        type: "SINGLE_CORRECT",
        positive: 2,
        negative: 0.5,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 100,
      },
      {
        label: "Cat-3 MSQ (+2 / 0 Partial)",
        type: "MULTIPLE_CORRECT",
        positive: 2,
        negative: 0,
        partial: 0,
        strategy: "PARTIAL_PROPORTIONAL",
        timeSec: 120,
      },
    ],
  },
  {
    id: "NEET_UG",
    label: "NEET UG",
    group: "Competitive",
    domain: "ACADEMIC",
    tint: "emerald",
    tagline:
      "Physics, Chemistry & Biology • Fast Single Correct (+4/-1), Assertion-Reason & Statement Match",
    classLevels: ["11", "12"],
    term: "",
    subjectCodes: ["PHY", "CHEM", "BIO"],
    examCodes: ["NEET_UG"],
    pyqExam: "NEET_UG",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "ASSERTION_REASON", "MATRIX_MATCH"],
    presets: [
      {
        label: "NEET MCQ (+4 / -1)",
        type: "SINGLE_CORRECT",
        positive: 4,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 60,
      },
      {
        label: "Assertion-Reason (+4 / -1)",
        type: "ASSERTION_REASON",
        positive: 4,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 75,
      },
      {
        label: "Match Column (+4 / -1)",
        type: "MATRIX_MATCH",
        positive: 4,
        negative: 1,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 75,
      },
    ],
  },
  {
    id: "WBCHSE_SEM_1",
    label: "Sem 1 (XI)",
    group: "Board Semesters",
    domain: "ACADEMIC",
    tint: "sky",
    tagline:
      "WBCHSE Class 11 Semester 1 • OMR MCQ-based exam (No negative marking) • Shows Sem 1 chapters",
    classLevels: ["11"],
    term: "SEM_1",
    subjectCodes: ["PHY", "CHEM", "MATH", "BIO", "ENG", "BEN", "CS"],
    examCodes: ["WBCHSE_11"],
    pyqExam: "WBCHSE_11",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "ASSERTION_REASON", "TRUE_FALSE"],
    presets: [
      {
        label: "Sem 1 MCQ (+1 / 0)",
        type: "SINGLE_CORRECT",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 60,
      },
      {
        label: "Assertion-Reason (+1 / 0)",
        type: "ASSERTION_REASON",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 75,
      },
      {
        label: "True / False (+1 / 0)",
        type: "TRUE_FALSE",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 45,
      },
    ],
  },
  {
    id: "WBCHSE_SEM_2",
    label: "Sem 2 (XI)",
    group: "Board Semesters",
    domain: "ACADEMIC",
    tint: "sky",
    tagline:
      "WBCHSE Class 11 Semester 2 • Descriptive Written Exam (2m, 3m Short & 5m Long) • Shows Sem 2 chapters",
    classLevels: ["11"],
    term: "SEM_2",
    subjectCodes: ["PHY", "CHEM", "MATH", "BIO", "ENG", "BEN", "CS"],
    examCodes: ["WBCHSE_11"],
    pyqExam: "WBCHSE_11",
    defaultType: "SHORT_ANSWER",
    types: ["SHORT_ANSWER", "LONG_ANSWER", "NUMERICAL", "SINGLE_CORRECT"],
    presets: [
      {
        label: "Short Answer (2 Marks)",
        type: "SHORT_ANSWER",
        positive: 2,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 180,
      },
      {
        label: "Short Answer (3 Marks)",
        type: "SHORT_ANSWER",
        positive: 3,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 240,
      },
      {
        label: "Broad / Long (5 Marks)",
        type: "LONG_ANSWER",
        positive: 5,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 420,
      },
    ],
  },
  {
    id: "WBCHSE_SEM_3",
    label: "Sem 3 (XII)",
    group: "Board Semesters",
    domain: "ACADEMIC",
    tint: "sky",
    tagline:
      "WBCHSE Class 12 Semester 3 • OMR MCQ-based exam (No negative marking) • Shows Sem 3 chapters",
    classLevels: ["12"],
    term: "SEM_3",
    subjectCodes: ["PHY", "CHEM", "MATH", "BIO", "ENG", "BEN", "CS"],
    examCodes: ["WBCHSE_12"],
    pyqExam: "WBCHSE_12",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "ASSERTION_REASON", "TRUE_FALSE"],
    presets: [
      {
        label: "Sem 3 MCQ (+1 / 0)",
        type: "SINGLE_CORRECT",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 60,
      },
      {
        label: "Assertion-Reason (+1 / 0)",
        type: "ASSERTION_REASON",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 75,
      },
    ],
  },
  {
    id: "WBCHSE_SEM_4",
    label: "Sem 4 (XII)",
    group: "Board Semesters",
    domain: "ACADEMIC",
    tint: "sky",
    tagline:
      "WBCHSE Class 12 Semester 4 • Descriptive Board Exam (Short & Broad Answers) • Shows Sem 4 chapters",
    classLevels: ["12"],
    term: "SEM_4",
    subjectCodes: ["PHY", "CHEM", "MATH", "BIO", "ENG", "BEN", "CS"],
    examCodes: ["WBCHSE_12"],
    pyqExam: "WBCHSE_12",
    defaultType: "LONG_ANSWER",
    types: ["SHORT_ANSWER", "LONG_ANSWER", "NUMERICAL", "SINGLE_CORRECT"],
    presets: [
      {
        label: "Short Answer (2 Marks)",
        type: "SHORT_ANSWER",
        positive: 2,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 180,
      },
      {
        label: "Short Answer (3 Marks)",
        type: "SHORT_ANSWER",
        positive: 3,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 240,
      },
      {
        label: "Broad / Long (5 Marks)",
        type: "LONG_ANSWER",
        positive: 5,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 420,
      },
    ],
  },
  {
    id: "CBSE_12",
    label: "CBSE Board",
    group: "Board Semesters",
    domain: "ACADEMIC",
    tint: "amber",
    tagline:
      "CBSE Class 11–12 • Mixed MCQ, Assertion-Reason, Short (2–3m) & Long (5m) Board questions",
    classLevels: ["12"],
    term: "",
    subjectCodes: ["PHY", "CHEM", "MATH", "BIO", "ENG", "CS"],
    examCodes: ["CBSE_12"],
    pyqExam: "CBSE_12",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "ASSERTION_REASON", "SHORT_ANSWER", "LONG_ANSWER", "NUMERICAL"],
    presets: [
      {
        label: "Sec A: MCQ (+1 / 0)",
        type: "SINGLE_CORRECT",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 60,
      },
      {
        label: "Assertion-Reason (+1 / 0)",
        type: "ASSERTION_REASON",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 75,
      },
      {
        label: "Short (3 Marks)",
        type: "SHORT_ANSWER",
        positive: 3,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 240,
      },
      {
        label: "Long (5 Marks)",
        type: "LONG_ANSWER",
        positive: 5,
        negative: 0,
        partial: 0,
        strategy: "MANUAL",
        timeSec: 420,
      },
    ],
  },
  {
    id: "NON_ACADEMIC",
    label: "Non-Academic / Fun",
    group: "Fun & Trivia",
    domain: "NON_ACADEMIC",
    tint: "fuchsia",
    tagline:
      "Clean Trivia & Fun Quiz Studio • No syllabus clutter — just pick a category, write & publish!",
    classLevels: [],
    term: "",
    subjectCodes: [],
    examCodes: ["FUN_QUIZ"],
    pyqExam: "",
    defaultType: "SINGLE_CORRECT",
    types: ["SINGLE_CORRECT", "TRUE_FALSE", "MULTIPLE_CORRECT", "INTEGER"],
    presets: [
      {
        label: "Quick Trivia MCQ (+1 / 0)",
        type: "SINGLE_CORRECT",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 30,
      },
      {
        label: "Rapid True / False (+1 / 0)",
        type: "TRUE_FALSE",
        positive: 1,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 20,
      },
      {
        label: "Bonus Multi-Choice (+2 / 0)",
        type: "MULTIPLE_CORRECT",
        positive: 2,
        negative: 0,
        partial: 0,
        strategy: "EXACT_MATCH",
        timeSec: 45,
      },
    ],
  },
];

export const PROFILE_BY_ID = Object.fromEntries(EXAM_PROFILES.map((p) => [p.id, p]));

export const filterSubjectsForProfile = (subjects = [], profile, showAll = false) => {
  if (showAll || !profile?.subjectCodes?.length) return subjects;
  const allowed = new Set(profile.subjectCodes.map((c) => c.toUpperCase()));
  const filtered = subjects.filter((s) => allowed.has(String(s.code || "").toUpperCase()));
  return filtered.length > 0 ? filtered : subjects;
};

export const filterChaptersForProfile = (chapters = [], profile, showAll = false) => {
  if (showAll || !profile) return chapters;
  let filtered = chapters;

  if (profile.term) {
    const byTerm = filtered.filter((c) => !c.term || c.term === profile.term);
    if (byTerm.length > 0) filtered = byTerm;
  } else if (profile.classLevels?.length === 1) {
    const lvl = profile.classLevels[0];
    const byClass = filtered.filter(
      (c) => !c.classLevels?.length || c.classLevels.includes(lvl)
    );
    if (byClass.length > 0) filtered = byClass;
  }

  return filtered;
};

export const matchExamIds = (exams = [], profile) => {
  if (!profile?.examCodes?.length || !exams.length) return [];
  const wanted = new Set(profile.examCodes.map((c) => c.toUpperCase()));
  return exams
    .filter((ex) => wanted.has(String(ex.code || "").toUpperCase()))
    .map((ex) => ex._id);
};

/**
 * B8: Infers the matching Studio exam profile ID when editing an existing question.
 */
export const inferProfileIdForQuestion = (question, examsList = []) => {
  if (!question) return "JEE_MAIN";
  if (question.domain === "NON_ACADEMIC") return "NON_ACADEMIC";

  const term = question.academic?.term;
  if (term && /^SEM_[1-4]$/.test(term)) {
    return `WBCHSE_${term}`;
  }

  const examIds = new Set(
    [
      ...(question.academic?.examIds || []),
      ...(question.academic?.boardIds || []),
    ].map((e) => String(e?._id || e))
  );

  const matchedCodes = new Set();
  for (const e of question.academic?.examIds || []) {
    if (e?.code) matchedCodes.add(String(e.code).toUpperCase());
  }
  for (const e of examsList || []) {
    if (examIds.has(String(e._id)) && e.code) {
      matchedCodes.add(String(e.code).toUpperCase());
    }
  }

  if (matchedCodes.has("JEE_ADV") || matchedCodes.has("JEE_ADVANCED")) return "JEE_ADV";
  if (matchedCodes.has("WBJEE")) return "WBJEE";
  if (matchedCodes.has("NEET") || matchedCodes.has("NEET_UG")) return "NEET_UG";
  if (matchedCodes.has("CBSE_12") || matchedCodes.has("CBSE")) return "CBSE_12";
  if (matchedCodes.has("JEE_MAIN")) return "JEE_MAIN";

  return "JEE_MAIN";
};
