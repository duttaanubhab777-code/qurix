import { convertNaturalMathToLatex } from "../../utils/mathAutoConvert.js";

/**
 * Pure helpers for the Question Studio: validation, payload building and
 * lightweight "intelligence" (type suggestion, safe defaults).
 * Mirrors the server rules in server/src/utils/question-rules.js so mistakes
 * are caught before the request is sent.
 */

export const OPTION_KEYS = ["A", "B", "C", "D", "E", "F"];

export const OPTION_BASED_TYPES = new Set([
  "SINGLE_CORRECT",
  "MULTIPLE_CORRECT",
  "ASSERTION_REASON",
  "MATRIX_MATCH",
]);
export const SINGLE_CHOICE_TYPES = new Set(["SINGLE_CORRECT", "ASSERTION_REASON", "TRUE_FALSE"]);
export const MULTI_CHOICE_TYPES = new Set(["MULTIPLE_CORRECT", "MATRIX_MATCH"]);
export const NUMERIC_TYPES = new Set(["NUMERICAL", "INTEGER"]);
export const SUBJECTIVE_TYPES = new Set(["SHORT_ANSWER", "LONG_ANSWER"]);

export const STANDARD_AR_OPTIONS = [
  "Both Assertion (A) and Reason (R) are true and Reason (R) is the correct explanation of Assertion (A).",
  "Both Assertion (A) and Reason (R) are true but Reason (R) is NOT the correct explanation of Assertion (A).",
  "Assertion (A) is true but Reason (R) is false.",
  "Assertion (A) is false but Reason (R) is true.",
];

export const createInitialOptions = () =>
  OPTION_KEYS.slice(0, 4).map((key) => ({ key, text: "", assets: [] }));

export const createAssertionReasonOptions = () =>
  STANDARD_AR_OPTIONS.map((text, i) => ({ key: OPTION_KEYS[i], text, assets: [] }));

export const makeSubjectCode = (name = "") => {
  const cleaned = String(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (cleaned.length >= 2) return cleaned.slice(0, 12);
  // বাংলা/অন্য ভাষার নামে ASCII কোড না বানানো গেলে র‍্যান্ডম কোড, যাতে ডুপ্লিকেট না হয়
  return `SUB${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
};

export const normalizeSlug = (value = "") =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const hasContent = (text, assets) =>
  Boolean(String(text || "").trim()) || (Array.isArray(assets) && assets.length > 0);

const isFiniteNumberString = (v) => v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v));

/** Keep the correct-answer selection valid for the chosen type. */
export const normalizeCorrectOptions = (type, current = [], optionKeys = OPTION_KEYS) => {
  const valid = (current || []).filter((k) => optionKeys.includes(k));
  if (type === "TRUE_FALSE") {
    const tf = valid.find((k) => k === "A" || k === "B");
    return tf ? [tf] : [];
  }
  if (SINGLE_CHOICE_TYPES.has(type)) return valid.length > 0 ? [valid[0]] : [];
  if (MULTI_CHOICE_TYPES.has(type)) return valid;
  return [];
};

const RE_AR = /\bassertion\b[\s\S]{0,400}\breason\b|\bstatement[\s-]*(?:i|1)\b[\s\S]{0,600}\bstatement[\s-]*(?:ii|2)\b|দাবি[\s\S]{0,200}কারণ/i;
const RE_MATCH = /match\s+(?:the\s+)?(?:following|column|list)|column[\s-]*(?:i|1|a)\b[\s\S]{0,400}column[\s-]*(?:ii|2|b)\b|মিলিয়ে/i;
const RE_TF = /true\s*(?:or|\/)\s*false|সত্য\s*(?:বা|না|\/|অথবা)\s*মিথ্যা/i;
const RE_MULTI = /one or more|more than one|multiple correct|which of the following (?:are|is\/are)|এক বা একাধিক/i;
const RE_INTEGER = /nearest integer|integer type|answer is an integer|পূর্ণসংখ্যা/i;

/**
 * Looks at what the admin typed and suggests a better question type.
 * Returns null when the current type already looks right.
 */
export const suggestQuestionType = (stem = "", options = [], currentType = "SINGLE_CORRECT") => {
  const text = String(stem || "").trim();
  if (text.length < 12) return null;

  const filled = options.filter((o) => String(o.text || "").trim());
  let suggestion = null;

  if (RE_AR.test(text) && currentType !== "ASSERTION_REASON") suggestion = "ASSERTION_REASON";
  else if (RE_TF.test(text) && currentType !== "TRUE_FALSE") suggestion = "TRUE_FALSE";
  else if (RE_MATCH.test(text) && !["MATRIX_MATCH", "SINGLE_CORRECT"].includes(currentType))
    suggestion = "MATRIX_MATCH";
  else if (RE_MULTI.test(text) && currentType === "SINGLE_CORRECT") suggestion = "MULTIPLE_CORRECT";
  else if (RE_INTEGER.test(text) && !NUMERIC_TYPES.has(currentType)) suggestion = "INTEGER";
  else if (
    filled.length >= 2 &&
    (NUMERIC_TYPES.has(currentType) || SUBJECTIVE_TYPES.has(currentType))
  )
    suggestion = "SINGLE_CORRECT";

  return suggestion && suggestion !== currentType ? suggestion : null;
};

const filledOptions = (form) =>
  form.type === "TRUE_FALSE"
    ? [{ key: "A" }, { key: "B" }]
    : (form.options || []).filter((o) => String(o.text || "").trim() || o.assets?.length > 0);

/**
 * Validates the form before saving. `errors` block saving, `warnings` do not.
 */
export const validateQuestionForm = (form) => {
  const errors = [];
  const warnings = [];
  const { type } = form;

  if (form.domain === "ACADEMIC") {
    if (!form.subjectId) errors.push("Select a Subject.");
    if (form.subjectId && !form.chapterId) errors.push("Select a Chapter (or add a new one).");
  } else if (normalizeSlug(form.categorySlug).length < 2) {
    errors.push("Pick or type a quiz category.");
  }

  if (!hasContent(form.stemText, form.questionAssets)) {
    errors.push("Write the question text or add a question image.");
  }

  if (OPTION_BASED_TYPES.has(type) || type === "TRUE_FALSE") {
    const filled = filledOptions(form);
    const keys = filled.map((o) => o.key);
    const correct = form.correctOptions || [];

    if (filled.length < 2) errors.push("Add at least 2 options.");
    if (SINGLE_CHOICE_TYPES.has(type) && correct.length !== 1) {
      errors.push("Mark exactly 1 correct option.");
    }
    if (MULTI_CHOICE_TYPES.has(type) && correct.length < 1) {
      errors.push("Mark at least 1 correct option.");
    }
    const missing = correct.filter((k) => !keys.includes(k));
    if (missing.length > 0) {
      errors.push(`Correct option ${missing.join(", ")} is empty — fill it or choose another.`);
    }

    if (type !== "TRUE_FALSE") {
      const texts = (form.options || [])
        .map((o) => String(o.text || "").trim().toLowerCase())
        .filter(Boolean);
      if (new Set(texts).size !== texts.length) warnings.push("Two options have identical text.");
      if (filled.length === 2 && type === "SINGLE_CORRECT") {
        warnings.push("Only 2 options filled — most exams use 4.");
      }
    }
  }

  if (NUMERIC_TYPES.has(type)) {
    const hasValue = isFiniteNumberString(form.numericValue);
    const hasMin = isFiniteNumberString(form.rangeMin);
    const hasMax = isFiniteNumberString(form.rangeMax);

    if (!hasValue && !(hasMin && hasMax)) {
      errors.push("Enter the exact answer value, or both Range Min and Range Max.");
    }
    if (hasMin && hasMax && Number(form.rangeMin) > Number(form.rangeMax)) {
      errors.push("Range Min cannot be greater than Range Max.");
    }
    if (hasValue) {
      const num = Number(form.numericValue);
      if (type === "INTEGER" && !Number.isInteger(num)) {
        errors.push("Integer type needs a whole-number answer (no decimals).");
      }
      if (!form.allowNegative && num < 0) {
        errors.push("Answer is negative but 'Allow Negative' is off.");
      }
      if (type === "NUMERICAL" && !Number.isInteger(num) && !form.allowDecimal) {
        warnings.push("Decimal answer detected — 'Allow Decimal' was switched on for you.");
      }
    }
    if (isFiniteNumberString(form.tolerance) && Number(form.tolerance) < 0) {
      errors.push("Tolerance cannot be negative.");
    }
  }

  if (SUBJECTIVE_TYPES.has(type)) {
    const hasModel =
      Boolean(String(form.subjectiveAnswer || "").trim()) ||
      hasContent(form.solutionText, form.solutionAssets);
    if (!hasModel) {
      errors.push("Add a model answer (or a step-by-step solution) for this written question.");
    }
  }

  if (!(Number(form.positiveMarks) > 0)) errors.push("Positive marks must be greater than 0.");
  if (Number(form.negativeMarks) < 0 || Number(form.partialMarks) < 0) {
    errors.push("Negative / partial marks cannot be below 0.");
  }

  const time = Number(form.estimatedTimeSec);
  if (!Number.isFinite(time) || time < 5 || time > 3600) {
    errors.push("Estimated time must be between 5 and 3600 seconds.");
  }

  if (String(form.solutionHint || "").length > 400) {
    warnings.push("Hint is long — it will be trimmed to 500 characters.");
  }

  if (!hasContent(form.solutionText, form.solutionAssets) && !SUBJECTIVE_TYPES.has(type)) {
    warnings.push("No solution added — students will not see an explanation.");
  }

  return { errors, warnings };
};

const latex = (value) => convertNaturalMathToLatex(String(value || "").trim());

/**
 * Builds the exact API payload for POST /questions.
 */
export const buildQuestionPayload = (form, { status, allowDuplicate = false } = {}) => {
  const { type } = form;
  const isOptionBased = OPTION_BASED_TYPES.has(type);
  const isTF = type === "TRUE_FALSE";
  const isNum = NUMERIC_TYPES.has(type);
  const isSubj = SUBJECTIVE_TYPES.has(type);

  const options = isTF
    ? [
        { key: "A", content: { text: "True", assets: [] } },
        { key: "B", content: { text: "False", assets: [] } },
      ]
    : isOptionBased
      ? (form.options || [])
          .filter((o) => String(o.text || "").trim() || o.assets?.length > 0)
          .map((o) => ({
            key: o.key,
            content: { text: latex(o.text), assets: o.assets || [] },
          }))
      : [];

  const tags = [
    ...new Set(
      String(form.tagsInput || "")
        .split(",")
        .map((t) => t.trim().slice(0, 60))
        .filter(Boolean)
    ),
  ].slice(0, 25);

  const numericValue = isFiniteNumberString(form.numericValue) ? Number(form.numericValue) : null;
  const decimalNeeded = isNum && numericValue !== null && !Number.isInteger(numericValue);
  const allowDecimal = type === "INTEGER" ? false : Boolean(form.allowDecimal) || decimalNeeded;

  const answer = {
    correctOptions: isOptionBased || isTF ? form.correctOptions : [],
    ...(isNum
      ? {
          numericValue,
          numericRange: {
            min: isFiniteNumberString(form.rangeMin) ? Number(form.rangeMin) : null,
            max: isFiniteNumberString(form.rangeMax) ? Number(form.rangeMax) : null,
          },
          tolerance: isFiniteNumberString(form.tolerance) ? Number(form.tolerance) : null,
          unit: String(form.unit || "").trim() || null,
        }
      : {}),
    ...(isSubj
      ? {
          textAnswer: String(form.subjectiveAnswer || "").trim()
            ? latex(form.subjectiveAnswer).slice(0, 4000)
            : null,
        }
      : {}),
  };

  const academic = form.domain === "ACADEMIC";

  return {
    domain: form.domain,
    ...(academic
      ? {
          subjectId: form.subjectId,
          chapterId: form.chapterId,
          academic: {
            classLevels: form.classLevels || [],
            examIds: form.examIds || [],
            term: form.term || null,
          },
          source: form.isPyq
            ? {
                isPyq: true,
                examCode: form.pyqExamCode || null,
                year: form.pyqYear ? Number(form.pyqYear) : null,
                shift: String(form.pyqShift || "").trim() || null,
                reference: String(form.pyqReference || "").trim(),
              }
            : { isPyq: false, examCode: null, year: null, shift: null, reference: "" },
        }
      : { categorySlug: normalizeSlug(form.categorySlug) }),
    topicSlug: form.topicSlug ? (academic ? form.topicSlug : normalizeSlug(form.topicSlug)) : null,
    type,
    difficulty: form.difficulty,
    nature: form.nature || null,
    language: form.language,
    status: status || form.status,
    tags,
    estimatedTimeSec: Math.round(Number(form.estimatedTimeSec) || 60),
    content: { text: latex(form.stemText), assets: form.questionAssets || [] },
    options,
    answer,
    ...(isNum
      ? {
          numericConfig: {
            allowDecimal,
            decimalPlaces:
              type === "INTEGER" || !allowDecimal
                ? 0
                : Math.min(4, Math.max(1, Number(form.decimalPlaces) || 2)),
            allowNegative: Boolean(form.allowNegative),
          },
        }
      : {}),
    solution: {
      hint: latex(form.solutionHint).slice(0, 500),
      content: { text: latex(form.solutionText), assets: form.solutionAssets || [] },
    },
    marks: {
      positive: Number(form.positiveMarks),
      negative: Number(form.negativeMarks) || 0,
      partial: Number(form.partialMarks) || 0,
      strategy: form.scoringStrategy,
    },
    ...(allowDuplicate ? { allowDuplicate: true } : {}),
  };
};

/** Maps the OCR / Smart-Paste parser candidate onto Studio form fields. */
export const candidateToFormPatch = (cand) => {
  const type = cand.type || "SINGLE_CORRECT";
  const patch = { type, stemText: cand.stem || "" };

  if (cand.options?.length >= 2) {
    const keys = OPTION_KEYS.slice(0, Math.max(4, Math.min(6, cand.options.length)));
    patch.options = keys.map((key) => {
      const found = cand.options.find((o) => o.key === key);
      return { key, text: found?.text || "", assets: [] };
    });
  } else if (type === "TRUE_FALSE") {
    patch.options = createInitialOptions();
  } else {
    patch.options = createInitialOptions();
  }

  const patchOptionKeys = type === "TRUE_FALSE" ? ["A", "B"] : patch.options.map((o) => o.key);
  patch.correctOptions = normalizeCorrectOptions(type, cand.correctOptions || [], patchOptionKeys);
  patch.numericValue = cand.numericValue ?? "";
  patch.unit = cand.unit || "";
  patch.subjectiveAnswer = cand.textAnswer || "";
  patch.solutionText = cand.solutionText || "";
  if (cand.language === "BN" || cand.language === "EN") patch.language = cand.language;
  if (cand.marks && cand.marks > 0) patch.positiveMarks = cand.marks;
  if (cand.pyq?.isPyq) {
    patch.isPyq = true;
    if (cand.pyq.examCode) patch.pyqExamCode = cand.pyq.examCode;
    if (cand.pyq.year) patch.pyqYear = String(cand.pyq.year);
    if (cand.pyq.shift) patch.pyqShift = cand.pyq.shift;
    if (cand.pyq.reference) patch.pyqReference = cand.pyq.reference;
  } else if (cand.pyq && cand.pyq.isPyq === false) {
    patch.isPyq = false;
    patch.pyqExamCode = "";
    patch.pyqYear = "";
    patch.pyqShift = "";
    patch.pyqReference = "";
  }

  return patch;
};
