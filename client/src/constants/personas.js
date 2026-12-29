export const CLASS_LEVEL_OPTIONS = Object.freeze([
  { id: "11", label: "Class 11", labelBn: "ক্লাস ১১", classLevels: ["11"], hint: "Semester 1 & 2 / Class 11 syllabus" },
  { id: "12", label: "Class 12", labelBn: "ক্লাস ১২", classLevels: ["12"], hint: "Semester 3 & 4 / Class 12 syllabus" },
  { id: "both", label: "Dropper / Passed 12", labelBn: "ড্রপার / ১২ পাস", classLevels: ["11", "12"], hint: "Full Class 11 + 12 syllabus" },
]);

export const ALL_CLASS_LEVEL_OPTIONS = Object.freeze([
  { id: "6", label: "Class 6", labelBn: "ক্লাস ৬", classLevels: ["6"], hint: "Middle school Class 6 curriculum" },
  { id: "7", label: "Class 7", labelBn: "ক্লাস ৭", classLevels: ["7"], hint: "Middle school Class 7 curriculum" },
  { id: "8", label: "Class 8", labelBn: "ক্লাস ৮", classLevels: ["8"], hint: "Middle school Class 8 curriculum" },
  { id: "9", label: "Class 9", labelBn: "ক্লাস ৯", classLevels: ["9"], hint: "Secondary Class 9 curriculum" },
  { id: "10", label: "Class 10", labelBn: "ক্লাস ১০", classLevels: ["10"], hint: "Board Class 10 (Madhyamik / CBSE / ICSE)" },
  ...CLASS_LEVEL_OPTIONS,
]);

export const PERSONA_CONFIGS = Object.freeze({
  JEE: {
    id: "JEE",
    dataAttr: "jee",
    accent: "blue",
    subjectOrder: ["PHY", "CHEM", "MATH"],
    defaultQuestionTypes: ["SINGLE_CORRECT", "NUMERICAL", "INTEGER"],
    showPyqShortcut: true,
    showTerms: false,
    heroTitle: { EN: "Crack JEE with precision", BN: "লক্ষ্য JEE — নিখুঁত প্রস্তুতি" },
    heroSubtitle: {
      EN: "High-yield PCM mocks, numerical drills & PYQ sprints tailored to your class.",
      BN: "তোমার ক্লাস অনুযায়ী PCM মক টেস্ট, নিউমেরিক্যাল প্র্যাকটিস ও PYQ।",
    },
    quickPreset: { EN: "Physics + Math Speed Drill", BN: "ফিজিক্স + ম্যাথ স্পিড ড্রিল" },
  },
  NEET: {
    id: "NEET",
    dataAttr: "neet",
    accent: "green",
    subjectOrder: ["BIO", "PHY", "CHEM"],
    defaultQuestionTypes: ["SINGLE_CORRECT", "ASSERTION_REASON", "STATEMENT_BASED"],
    showPyqShortcut: true,
    showTerms: false,
    heroTitle: { EN: "Master NEET UG", BN: "লক্ষ্য NEET UG" },
    heroSubtitle: {
      EN: "Biology-first NCERT mastery, assertion-reason drills & timed speed tests.",
      BN: "বায়োলজি-ফার্স্ট NCERT প্র্যাকটিস ও টাইমড মক টেস্ট।",
    },
    quickPreset: { EN: "Biology NCERT Sprint", BN: "বায়োলজি NCERT স্প্রিন্ট" },
  },
  WBJEE: {
    id: "WBJEE",
    dataAttr: "wbjee",
    accent: "emerald",
    subjectOrder: ["MATH", "PHY", "CHEM"],
    defaultQuestionTypes: ["SINGLE_CORRECT", "MULTIPLE_CORRECT"],
    showPyqShortcut: true,
    showPartialMarkingChip: true,
    showTerms: false,
    heroTitle: { EN: "Ace WBJEE", BN: "লক্ষ্য WBJEE" },
    heroSubtitle: {
      EN: "Category I, II & III partial-marking drills calibrated for Paper I & II.",
      BN: "ক্যাটাগরি ১, ২ ও ৩ পার্শিয়াল মার্কিং অনুযায়ী প্র্যাকটিস।",
    },
    quickPreset: { EN: "WBJEE Category III Drill", BN: "WBJEE ক্যাটাগরি ৩ প্র্যাকটিস" },
  },
  BOARD: {
    id: "BOARD",
    dataAttr: "board",
    accent: "amber",
    subjectOrder: ["PHY", "CHEM", "MATH", "BIO"],
    defaultQuestionTypes: ["SINGLE_CORRECT", "SHORT_ANSWER", "LONG_ANSWER", "DESCRIPTIVE"],
    showPyqShortcut: false,
    showTerms: true,
    heroTitle: { EN: "Excel in Board Semesters", BN: "বোর্ড সেমিস্টারে সেরা ফল" },
    heroSubtitle: {
      EN: "Semester-wise chapter tests with MCQ + descriptive practice for your class.",
      BN: "ক্লাস ও সেমিস্টার অনুযায়ী অধ্যায়ভিত্তিক MCQ ও লিখিত প্র্যাকটিস।",
    },
    quickPreset: { EN: "Semester Chapter Test", BN: "সেমিস্টার অধ্যায় টেস্ট" },
  },
  FUN: {
    id: "FUN",
    dataAttr: "fun",
    accent: "violet",
    subjectOrder: [],
    defaultQuestionTypes: ["SINGLE_CORRECT"],
    showPyqShortcut: false,
    showTerms: false,
    heroTitle: { EN: "Enter the Fun Arena", BN: "ফান অ্যারেনায় স্বাগতম" },
    heroSubtitle: {
      EN: "Pick an Arena, lock in a Spotlight, and climb the trivia leaderboard.",
      BN: "অ্যারেনা ও স্পটলাইট বেছে নাও, কুইজ খেলো আর লিডারবোর্ডে ওঠো।",
    },
    quickPreset: { EN: "Arena Shuffle Blitz", BN: "অ্যারেনা শাফেল কুইজ" },
  },
  MIXED: {
    id: "MIXED",
    dataAttr: "jee",
    accent: "blue",
    subjectOrder: ["PHY", "CHEM", "MATH", "BIO"],
    defaultQuestionTypes: ["SINGLE_CORRECT", "NUMERICAL"],
    showPyqShortcut: true,
    showTerms: false,
    heroTitle: { EN: "Your Personalised Qurix", BN: "তোমার পার্সোনালাইজড Qurix" },
    heroSubtitle: {
      EN: "Switch seamlessly between your target exams, classes, and Fun Arenas.",
      BN: "তোমার টার্গেট পরীক্ষা, ক্লাস ও ফান অ্যারেনার মধ্যে সহজেই সুইচ করো।",
    },
    quickPreset: { EN: "Mixed Syllabus Sprint", BN: "মিক্সড সিলেবাস প্র্যাকটিস" },
  },
});

export function mapExamCodeToPersona(code = "", category = "") {
  const c = String(code || "").toUpperCase();
  if (c === "JEE_MAIN" || c === "JEE_ADV" || c.startsWith("JEE")) return "JEE";
  if (c === "NEET_UG" || c.startsWith("NEET")) return "NEET";
  if (c === "WBJEE") return "WBJEE";
  if (c === "FUN_QUIZ" || c === "FUN") return "FUN";
  if (c.startsWith("WBCHSE") || c.startsWith("CBSE") || category === "BOARD") return "BOARD";
  return "JEE";
}

export function derivePersona(targetExams = []) {
  if (!Array.isArray(targetExams) || targetExams.length === 0) {
    return "JEE";
  }
  const personas = [...new Set(targetExams.map((ex) => mapExamCodeToPersona(ex.code, ex.category)))];
  if (personas.length === 1) return personas[0];
  if (personas.every((p) => p === "FUN")) return "FUN";
  return "MIXED";
}

export function derivePrimaryClass(classLevels = []) {
  const set = new Set((classLevels || []).map(String));
  if (set.has("11") && set.has("12")) return "both";
  if (set.has("12")) return "12";
  if (set.has("11")) return "11";
  return "12";
}

export function deriveTermsForClasses(classLevels = []) {
  const set = new Set((classLevels || []).map(String));
  const terms = [];
  if (set.has("11")) terms.push("SEM_1", "SEM_2");
  if (set.has("12")) terms.push("SEM_3", "SEM_4");
  if (terms.length === 0) return ["SEM_1", "SEM_2", "SEM_3", "SEM_4"];
  return terms;
}

export function orderSubjectsForPersona(subjects = [], personaId = "JEE") {
  const cfg = PERSONA_CONFIGS[personaId] || PERSONA_CONFIGS.JEE;
  const order = cfg.subjectOrder || [];
  if (!order.length) return [...subjects];
  return [...subjects].sort((a, b) => {
    const ia = order.indexOf(String(a.code || "").toUpperCase());
    const ib = order.indexOf(String(b.code || "").toUpperCase());
    const ra = ia === -1 ? 99 : ia;
    const rb = ib === -1 ? 99 : ib;
    if (ra !== rb) return ra - rb;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });
}
