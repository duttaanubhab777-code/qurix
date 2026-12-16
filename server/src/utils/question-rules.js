import crypto from "node:crypto";
import { QUESTION_TYPES } from "../constants/question.constants.js";
import { ApiError } from "./ApiError.js";

export const OPTION_BASED_TYPES = new Set([
  QUESTION_TYPES.SINGLE_CORRECT,
  QUESTION_TYPES.MULTIPLE_CORRECT,
  QUESTION_TYPES.ASSERTION_REASON,
  QUESTION_TYPES.MATRIX_MATCH,
  QUESTION_TYPES.TRUE_FALSE,
]);

export const SINGLE_CHOICE_TYPES = new Set([
  QUESTION_TYPES.SINGLE_CORRECT,
  QUESTION_TYPES.ASSERTION_REASON,
  QUESTION_TYPES.TRUE_FALSE,
]);

export const MULTI_CHOICE_TYPES = new Set([
  QUESTION_TYPES.MULTIPLE_CORRECT,
  QUESTION_TYPES.MATRIX_MATCH,
]);

export const NUMERIC_TYPES = new Set([
  QUESTION_TYPES.NUMERICAL,
  QUESTION_TYPES.INTEGER,
]);

export const SUBJECTIVE_TYPES = new Set([
  QUESTION_TYPES.SHORT_ANSWER,
  QUESTION_TYPES.LONG_ANSWER,
]);

const LEADING_Q_NUM_RE =
  /^(?:q(?:uestion)?\.?\s*|প্রশ্ন\s*)?\(?[0-9০-৯]{1,3}\)?[\.\):।\-]\s+/i;

/**
 * LaTeX ডেলিমিটার, (ঐচ্ছিকভাবে স্টেমের) প্রশ্ন নম্বর, অতিরিক্ত স্পেস ও ইউনিকোড চিহ্ন নরমালাইজ করে
 * যাতে `x^2 + 3x` আর `$x^2 + 3x$` বা `Q1. x^2 + 3x` একই হ্যাশ তৈরি করে।
 * দশমিক সংখ্যা (যেমন `2.5`) ও গ্রুপিং ব্রেস (`{}`) অক্ষত রাখে।
 */
export const normalizeMathAndText = (
  text = "",
  { stripLeadingQuestionNumber = false } = {}
) => {
  let out = String(text || "");
  if (stripLeadingQuestionNumber) {
    out = out.replace(LEADING_Q_NUM_RE, "");
  }
  return out
    .replace(/\$\$|\$|\\\(|\\\)|\\\[|\\\]/g, "")
    .replace(/\\(?:left|right|displaystyle|textstyle|mathrm|text|mathbf)\b/g, "")
    .replace(/\\[,;:! ]/g, " ")
    .replace(/[−–—]/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/≤|\\le\b|\\leq\b/g, "<=")
    .replace(/≥|\\ge\b|\\geq\b/g, ">=")
    .replace(/≠|\\ne\b|\\neq\b/g, "!=")
    .replace(/π|\\pi\b/g, "pi")
    .replace(/θ|\\theta\b/g, "theta")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
};

const normalizeContentForHash = (content = {}, { isStem = false } = {}) => {
  const text = normalizeMathAndText(content?.text || "", {
    stripLeadingQuestionNumber: isStem,
  });
  const assets = Array.isArray(content?.assets)
    ? content.assets
        .map((a) => String(a?.sha256 || a?.publicId || a?.secureUrl || a?.url || "").trim())
        .filter(Boolean)
        .sort()
    : [];
  return {
    text,
    assets,
  };
};

/**
 * ডুপ্লিকেট প্রশ্ন ধরার জন্য ডোমেইন, টাইপ, ভাষা, নরমালাইজড কন্টেন্ট ও অপশন থেকে SHA-256 হ্যাশ তৈরি করে।
 */
export const computeQuestionContentHash = ({
  domain,
  type,
  language,
  content,
  options = [],
}) => {
  const canonicalOptions = Array.isArray(options)
    ? options
        .map((opt) => ({
          key: String(opt?.key || "").trim().toUpperCase(),
          content: normalizeContentForHash(opt?.content, { isStem: false }),
        }))
        .sort((a, b) => a.key.localeCompare(b.key))
    : [];

  const canonicalPayload = JSON.stringify({
    domain: String(domain || "ACADEMIC").toUpperCase(),
    type: String(type || "SINGLE_CORRECT").toUpperCase(),
    language: String(language || "EN").toUpperCase(),
    content: normalizeContentForHash(content, { isStem: true }),
    options: canonicalOptions,
  });

  return crypto.createHash("sha256").update(canonicalPayload).digest("hex");
};

/**
 * অপশন-ভিত্তিক ফিঙ্গারপ্রিন্ট (ছবি-ভিত্তিক বনাম টেক্সট-ভিত্তিক একই প্রশ্ন ধরার জন্য)।
 */
export const computeOptionsSignature = (options = []) => {
  if (!Array.isArray(options) || options.length < 2) return "";
  const vals = options
    .map((o) => normalizeMathAndText(o?.content?.text || ""))
    .filter(Boolean)
    .sort();
  if (vals.length < 2) return "";
  return crypto.createHash("sha256").update(vals.join("|")).digest("hex").slice(0, 16);
};

/**
 * ফাজি নিয়ার-ডুপ্লিকেট (Jaccard token similarity) গণনা করে।
 */
export const PHASH_SIMILARITY_THRESHOLD = 10;

/**
 * Computes Hamming distance between two 64-bit hexadecimal perceptual hashes (Cloudinary phash).
 * Returns Infinity if either hash is missing or malformed.
 */
export const computePhashDistance = (hashA = "", hashB = "") => {
  const a = String(hashA || "").trim().toLowerCase();
  const b = String(hashB || "").trim().toLowerCase();
  if (!/^[a-f0-9]{16}$/.test(a) || !/^[a-f0-9]{16}$/.test(b)) {
    return Infinity;
  }
  let xor = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let dist = 0;
  while (xor > 0n) {
    dist += Number(xor & 1n);
    xor >>= 1n;
  }
  return dist;
};

export const computeTokenSimilarity = (textA = "", textB = "") => {
  const tokenize = (s) =>
    new Set(
      normalizeMathAndText(s, { stripLeadingQuestionNumber: true })
        .replace(/[^a-z0-9\u0980-\u09ff]+/g, " ")
        .split(" ")
        .filter((w) => w.length >= 2 || /^[0-9০-৯]$/.test(w))
    );
  const a = tokenize(textA);
  const b = tokenize(textB);
  if (a.size < 4 || b.size < 4) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter += 1;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
};

/**
 * NUMERICAL / INTEGER প্রশ্নের numericConfig স্বাভাবিক করে (allowDecimal ডিফল্ট false)।
 */
export const normalizeNumericConfig = (type, config = {}) => {
  if (type === QUESTION_TYPES.INTEGER) {
    return {
      allowDecimal: false,
      decimalPlaces: 0,
      allowNegative: Boolean(config?.allowNegative ?? false),
    };
  }

  const allowDecimal = Boolean(config?.allowDecimal ?? false);
  const rawPlaces = Number.isInteger(config?.decimalPlaces) ? config.decimalPlaces : 0;
  const decimalPlaces = allowDecimal ? Math.min(Math.max(rawPlaces, 1), 4) : 0;

  return {
    allowDecimal,
    decimalPlaces,
    allowNegative: Boolean(config?.allowNegative ?? false),
  };
};

const hasContentBody = (content) => {
  const hasText = Boolean(content?.text && String(content.text).trim().length > 0);
  const hasAssets = Array.isArray(content?.assets) && content.assets.length > 0;
  return hasText || hasAssets;
};

/**
 * প্রশ্নের ধরন অনুযায়ী অপশন, উত্তর ও numericConfig-এর সমস্ত বিজনেস রুল যাচাই করে।
 */
export const validateQuestionLogic = ({
  type,
  options = [],
  numericConfig = {},
  answer = {},
  solution = {},
}) => {
  const errors = [];

  if (OPTION_BASED_TYPES.has(type)) {
    const minOptions = type === QUESTION_TYPES.TRUE_FALSE ? 2 : 2;
    if (!Array.isArray(options) || options.length < minOptions) {
      errors.push({
        field: "options",
        message: `${type} questions must have at least ${minOptions} options`,
      });
    } else {
      const optionKeys = options.map((o) => String(o.key || "").trim().toUpperCase());
      const uniqueKeys = new Set(optionKeys);

      if (uniqueKeys.size !== optionKeys.length) {
        errors.push({
          field: "options",
          message: "Option keys must be unique (e.g., A, B, C, D)",
        });
      }

      const correctOptions = Array.isArray(answer?.correctOptions)
        ? [...new Set(answer.correctOptions.map((k) => String(k).trim().toUpperCase()))]
        : [];

      if (SINGLE_CHOICE_TYPES.has(type) && correctOptions.length !== 1) {
        errors.push({
          field: "answer.correctOptions",
          message: `${type} questions must have exactly 1 correct option`,
        });
      }

      // ফিক্সড রুল: MULTIPLE_CORRECT-এ 1টি বা 2+ উত্তর সবই অ্যালাউ থাকবে
      if (MULTI_CHOICE_TYPES.has(type) && correctOptions.length < 1) {
        errors.push({
          field: "answer.correctOptions",
          message: `${type} questions must have at least 1 correct option`,
        });
      }

      const invalidKeys = correctOptions.filter((k) => !uniqueKeys.has(k));
      if (invalidKeys.length > 0) {
        errors.push({
          field: "answer.correctOptions",
          message: `Correct options [${invalidKeys.join(", ")}] do not match provided option keys`,
        });
      }
    }
  } else if (NUMERIC_TYPES.has(type)) {
    if (Array.isArray(options) && options.length > 0) {
      errors.push({
        field: "options",
        message: `${type} questions must not include MCQ options`,
      });
    }

    const cfg = normalizeNumericConfig(type, numericConfig);
    const hasNumericValue =
      typeof answer?.numericValue === "number" && Number.isFinite(answer.numericValue);
    const hasMin =
      typeof answer?.numericRange?.min === "number" &&
      Number.isFinite(answer.numericRange.min);
    const hasMax =
      typeof answer?.numericRange?.max === "number" &&
      Number.isFinite(answer.numericRange.max);

    if (!hasNumericValue && !(hasMin && hasMax)) {
      errors.push({
        field: "answer",
        message: `${type} questions require either answer.numericValue or answer.numericRange (min & max)`,
      });
    }

    if (hasMin && hasMax && answer.numericRange.min > answer.numericRange.max) {
      errors.push({
        field: "answer.numericRange",
        message: "numericRange.min cannot be greater than numericRange.max",
      });
    }

    if (hasNumericValue) {
      if (!cfg.allowDecimal && !Number.isInteger(answer.numericValue)) {
        errors.push({
          field: "answer.numericValue",
          message: "Decimal answer is not allowed when numericConfig.allowDecimal is false",
        });
      }
      if (!cfg.allowNegative && answer.numericValue < 0) {
        errors.push({
          field: "answer.numericValue",
          message: "Negative answer is not allowed when numericConfig.allowNegative is false",
        });
      }
    }
  } else if (SUBJECTIVE_TYPES.has(type)) {
    if (Array.isArray(options) && options.length > 0) {
      errors.push({
        field: "options",
        message: `${type} questions must not include MCQ options`,
      });
    }

    const hasTextAnswer = Boolean(answer?.textAnswer && String(answer.textAnswer).trim());
    const hasModelSolution = hasContentBody(solution?.content);

    if (!hasTextAnswer && !hasModelSolution) {
      errors.push({
        field: "solution.content",
        message: `${type} questions must include a model answer in solution.content or answer.textAnswer`,
      });
    }
  }

  if (errors.length > 0) {
    throw ApiError.badRequest("Question rule validation failed", errors);
  }
};
