import {
  OPTION_BASED_TYPES,
  NUMERIC_TYPES,
  SUBJECTIVE_TYPES,
} from "./question-rules.js";

export const normalizeOptionKeys = (keys = []) => {
  if (!Array.isArray(keys)) return [];
  return [
    ...new Set(
      keys
        .map((k) => String(k || "").trim().toUpperCase())
        .filter(Boolean)
    ),
  ].sort();
};

export const normalizeNumericInput = (val) => {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
};

export const normalizeTextInput = (val) => {
  if (val === null || val === undefined) return null;
  const trimmed = String(val).trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const isResponseAttempted = (questionType, response) => {
  if (!response) return false;

  if (OPTION_BASED_TYPES.has(questionType)) {
    return normalizeOptionKeys(response.selectedOptions).length > 0;
  }

  if (NUMERIC_TYPES.has(questionType)) {
    return normalizeNumericInput(response.numericalAnswer) !== null;
  }

  if (SUBJECTIVE_TYPES.has(questionType)) {
    const hasText = normalizeTextInput(response.textAnswer) !== null;
    const hasSheets =
      Array.isArray(response.answerSheetUrls) &&
      response.answerSheetUrls.length > 0;
    return hasText || hasSheets;
  }

  return false;
};
