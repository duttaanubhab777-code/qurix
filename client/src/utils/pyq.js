export const PYQ_EXAM_OPTIONS = [
  { value: "", label: "All PYQ Exams" },
  { value: "JEE_MAIN", label: "JEE Main" },
  { value: "JEE_ADV", label: "JEE Advanced" },
  { value: "WBJEE", label: "WBJEE" },
  { value: "NEET_UG", label: "NEET UG" },
  { value: "WBCHSE_11", label: "WBCHSE Class 11" },
  { value: "WBCHSE_12", label: "WBCHSE Class 12" },
  { value: "CBSE_12", label: "CBSE Class 12" },
];

export const PYQ_EXAM_SELECT_OPTIONS = PYQ_EXAM_OPTIONS.filter((opt) => opt.value);

export const PYQ_EXAM_LABELS = {
  JEE_MAIN: "JEE Main",
  JEE_ADV: "JEE Advanced",
  WBJEE: "WBJEE",
  NEET_UG: "NEET UG",
  WBCHSE_11: "WBCHSE Class 11",
  WBCHSE_12: "WBCHSE Class 12",
  CBSE_12: "CBSE Class 12",
};

export function formatPyqExamName(examCode) {
  if (!examCode) return "";
  const upper = String(examCode).trim().toUpperCase();
  return PYQ_EXAM_LABELS[upper] || upper.replace(/_/g, " ");
}

export function isPyqSource(source) {
  return Boolean(
    source &&
      (source.isPyq ||
        source.examCode ||
        source.year ||
        source.shift ||
        source.reference)
  );
}

export function formatPyqBadgeText(source) {
  if (!source) return "";
  const examName = formatPyqExamName(source.examCode);
  const year = source.year ? String(source.year) : "";
  const shift = source.shift ? String(source.shift).trim() : "";
  const primary = [examName, year].filter(Boolean).join(" ");
  if (primary && shift) return `PYQ • ${primary} (${shift})`;
  if (primary) return `PYQ • ${primary}`;
  if (shift) return `PYQ • ${shift}`;
  return "PYQ";
}
