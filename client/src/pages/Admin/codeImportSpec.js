import { PROFILE_BY_ID, matchExamIds } from "./questionProfiles.js";
import {
  OPTION_BASED_TYPES,
  SINGLE_CHOICE_TYPES,
  NUMERIC_TYPES,
  SUBJECTIVE_TYPES,
  normalizeSlug,
  makeSubjectCode,
} from "./questionForm.js";

export const QURIX_PACK_SCHEMA = "qurix.pack.v1";

const LEADING_Q_NUM_RE =
  /^(?:q(?:uestion)?\.?\s*|প্রশ্ন\s*)?\(?[0-9০-৯]{1,3}\)?[\.\):।\-]\s*/i;

export const stripLeadingQuestionNumber = (text = "") =>
  String(text || "").replace(LEADING_Q_NUM_RE, "").trim();

const normalizeKey = (s = "") =>
  String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, "")
    .trim();

const EXAM_ALIASES = {
  jeemain: "JEE_MAIN",
  jeemains: "JEE_MAIN",
  jeeadvanced: "JEE_ADV",
  jeeadv: "JEE_ADV",
  neet: "NEET_UG",
  neetug: "NEET_UG",
  wbjee: "WBJEE",
  wbchse11: "WBCHSE_11",
  wbchse12: "WBCHSE_12",
  sem1: "WBCHSE_11",
  sem2: "WBCHSE_11",
  sem3: "WBCHSE_12",
  sem4: "WBCHSE_12",
  cbse: "CBSE",
  fun: "FUN",
  nonacademic: "FUN",
};

export const resolveProfileId = (rawExam = "") => {
  const cleaned = String(rawExam || "").trim().toUpperCase();
  if (PROFILE_BY_ID[cleaned]) return cleaned;
  const alias = EXAM_ALIASES[normalizeKey(rawExam)];
  if (alias && PROFILE_BY_ID[alias]) return alias;
  return "JEE_MAIN";
};

const STRATEGY_FOR_TYPE = (type) => {
  if (NUMERIC_TYPES.has(type)) return "NUMERICAL_TOLERANCE";
  if (SUBJECTIVE_TYPES.has(type)) return "MANUAL";
  if (type === "MULTIPLE_CORRECT") return "PARTIAL_PER_OPTION";
  return "EXACT_MATCH";
};

/**
 * Strips ```json ... ``` markdown fences if pasted directly from AI chat.
 */
export const extractJsonString = (raw = "") => {
  const trimmed = String(raw || "").trim();
  const fenceMatch = trimmed.match(/^```(?:json|qurix)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
};

/**
 * Converts an inline <svg>...</svg> string into a crisp 2x PNG File for Cloudinary upload.
 */
export const svgStringToPngFile = (svgString, filename = "qurix-graph.png") =>
  new Promise((resolve, reject) => {
    try {
      let cleanSvg = String(svgString || "").trim();
      if (!cleanSvg.includes("xmlns=")) {
        cleanSvg = cleanSvg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
      }
      const svgBlob = new Blob([cleanSvg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        try {
          const w = Math.max(img.naturalWidth || 640, 320);
          const h = Math.max(img.naturalHeight || 400, 220);
          const scale = 2;
          const canvas = document.createElement("canvas");
          canvas.width = w * scale;
          canvas.height = h * scale;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          canvas.toBlob(
            (blob) => {
              if (!blob) return reject(new Error("Could not rasterize SVG graph"));
              resolve(new File([blob], filename, { type: "image/png" }));
            },
            "image/png",
            0.95
          );
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Invalid SVG markup — could not render graph"));
      };
      img.src = url;
    } catch (err) {
      reject(err);
    }
  });

/**
 * Converts a data:image/...;base64,... string into a File for Cloudinary upload.
 */
export const dataUrlToFile = (dataUrl, filename = "qurix-diagram.png") => {
  const [header, b64] = String(dataUrl).split(",");
  const mimeMatch = header.match(/data:([^;]+);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const bin = atob(b64 || "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
};

/**
 * Normalizes a single question item from a Qurix Code Pack into a previewable & uploadable record.
 */
const VALID_NATURES = new Set([
  "CONCEPTUAL",
  "FORMULA_BASED",
  "NUMERICAL_HEAVY",
  "MEMORY_BASED",
  "MULTI_CONCEPT",
]);

const NATURE_ALIASES = {
  APPLICATION: "CONCEPTUAL",
  APPLIED: "CONCEPTUAL",
  THEORY: "CONCEPTUAL",
  THEORETICAL: "CONCEPTUAL",
  FORMULA: "FORMULA_BASED",
  CALCULATION: "NUMERICAL_HEAVY",
  NUMERICAL: "NUMERICAL_HEAVY",
  MEMORY: "MEMORY_BASED",
  FACTUAL: "MEMORY_BASED",
  MIXED: "MULTI_CONCEPT",
  ADVANCED: "MULTI_CONCEPT",
  CHALLENGER: "MULTI_CONCEPT",
};

const normalizeNature = (val) => {
  if (!val) return "";
  const up = String(val).trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (VALID_NATURES.has(up)) return up;
  return NATURE_ALIASES[up] || "";
};

const formatMatchTableMarkdown = (mt) => {
  if (!mt || !Array.isArray(mt.rows) || mt.rows.length === 0) return "";
  const headers =
    Array.isArray(mt.headers) && mt.headers.length >= 2
      ? mt.headers.map((h) => String(h || "").trim() || "Column")
      : ["Column - I", "Column - II"];
  const sep = headers.map(() => "---");
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${sep.join(" | ")} |`,
    ...mt.rows.map((row) => {
      const cells = Array.isArray(row) ? row : [row?.left || "", row?.right || ""];
      return `| ${headers.map((_, idx) => String(cells[idx] ?? "").trim()).join(" | ")} |`;
    }),
  ];
  return lines.join("\n");
};

const normalizeMediaSpec = (item = {}, prefix = "") => {
  const svg = item[`${prefix}Svg`] || item[`${prefix}diagramSvg`] || (prefix === "" ? item.diagramSvg : "") || "";
  const base64 = item[`${prefix}Base64`] || item[`${prefix}diagramBase64`] || (prefix === "" ? item.diagramBase64 : "") || "";
  const url = item[`${prefix}Url`] || item[`${prefix}diagramUrl`] || (prefix === "" ? item.diagramUrl : "") || "";
  const alt = item[`${prefix}Alt`] || item.diagramAlt || "Diagram";
  return {
    svg: String(svg || "").trim(),
    base64: String(base64 || "").trim(),
    url: String(url || "").trim(),
    alt: String(alt || "Diagram").trim(),
  };
};

export const parseQurixCodePack = (rawInput, { subjects = [], exams = [] } = {}) => {
  const jsonText = extractJsonString(rawInput);
  if (!jsonText) {
    throw new Error("Paste a Qurix JSON pack or upload a .qurix.json file first.");
  }

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Invalid JSON syntax: ${err.message}`);
  }

  const defaults = Array.isArray(parsed) ? {} : parsed.defaults || parsed.meta || {};
  const rawPassages = Array.isArray(parsed) ? [] : Array.isArray(parsed.passages) ? parsed.passages : [];
  const topLevelQuestions = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.questions)
      ? parsed.questions
      : Array.isArray(parsed.items)
        ? parsed.items
        : [];

  const findSubject = (rawSub) => {
    if (!rawSub) return null;
    const key = normalizeKey(rawSub);
    return (
      subjects.find(
        (s) =>
          s._id === rawSub ||
          normalizeKey(s.name) === key ||
          normalizeKey(s.code) === key ||
          normalizeKey(s.slug) === key
      ) || null
    );
  };

  // Parse passages[] and flatten any nested passage.questions[]
  const passageMap = new Map();
  const passages = [];
  const nestedPassageQuestions = [];

  rawPassages.forEach((rawP, pIdx) => {
    const pRef = String(rawP?.ref || rawP?.id || `P${pIdx + 1}`).trim();
    const pTitle = String(rawP?.title || `Passage ${pIdx + 1}`).trim();
    const pBaseText = String(rawP?.text || rawP?.body || rawP?.content?.text || "").trim();
    const pTableMd = formatMatchTableMarkdown(rawP?.matchTable || rawP?.columnMatch);
    const pText = pTableMd ? `${pBaseText}${pBaseText ? "\n\n" : ""}${pTableMd}` : pBaseText;
    const pSubjectName = String(rawP?.subject || defaults.subject || "").trim();
    const pMatchedSubject = findSubject(pSubjectName);
    const pChapterTitle = String(rawP?.chapter || defaults.chapter || "").trim();
    const pLanguage = String(rawP?.language || defaults.language || "EN").trim().toUpperCase();
    const pDifficulty = String(rawP?.difficulty || defaults.difficulty || "MEDIUM").trim().toUpperCase();
    const pMedia = normalizeMediaSpec(rawP || {});
    const pTags = Array.isArray(rawP?.tags)
      ? rawP.tags.map((t) => String(t).trim()).filter(Boolean)
      : [];
    const pErrors = [];
    if (!pTitle) pErrors.push("Passage title is required");
    if (!pText && !pMedia.svg && !pMedia.base64 && !pMedia.url) {
      pErrors.push("Passage text or diagram is required");
    }

    const parsedPassage = {
      index: pIdx,
      ref: pRef,
      title: pTitle,
      text: pText,
      subjectName: pSubjectName,
      matchedSubjectId: pMatchedSubject?._id || "",
      chapterTitle: pChapterTitle,
      classLevel: rawP?.classLevel ?? defaults.classLevel ?? null,
      language: pLanguage === "BN" ? "BN" : "EN",
      difficulty: ["EASY", "MEDIUM", "HARD"].includes(pDifficulty) ? pDifficulty : "MEDIUM",
      translationGroupId: String(rawP?.translationGroupId || "").trim() || null,
      tags: pTags,
      media: pMedia,
      uploadedAsset: null,
      errors: pErrors,
    };

    passages.push(parsedPassage);
    passageMap.set(pRef, parsedPassage);

    // Flatten nested passage.questions[] if provided
    if (Array.isArray(rawP?.questions)) {
      rawP.questions.forEach((childQ, cIdx) => {
        nestedPassageQuestions.push({
          ...childQ,
          passageRef: childQ?.passageRef || pRef,
          passageOrder: childQ?.passageOrder ?? cIdx + 1,
          subject: childQ?.subject || rawP?.subject,
          chapter: childQ?.chapter || rawP?.chapter,
          topic: childQ?.topic || rawP?.topic,
          exam: childQ?.exam || rawP?.exam,
          language: childQ?.language || rawP?.language,
          difficulty: childQ?.difficulty || rawP?.difficulty,
          pyq: childQ?.pyq || childQ?.source || rawP?.pyq || rawP?.source,
        });
      });
    }
  });

  const rawList = [...topLevelQuestions, ...nestedPassageQuestions];
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('JSON must contain a non-empty "questions" array (or "passages" with nested "questions").');
  }

  const passageOrderTracker = new Map();

  const items = rawList.map((raw, idx) => {
    const profileId = resolveProfileId(raw.exam || defaults.exam || "JEE_MAIN");
    const profile = PROFILE_BY_ID[profileId] || PROFILE_BY_ID.JEE_MAIN;
    const domain = raw.domain || defaults.domain || profile.domain || "ACADEMIC";

    const rawType = String(raw.type || defaults.type || "SINGLE_CORRECT")
      .trim()
      .toUpperCase();
    const type =
      OPTION_BASED_TYPES.has(rawType) || NUMERIC_TYPES.has(rawType) || SUBJECTIVE_TYPES.has(rawType)
        ? rawType
        : "SINGLE_CORRECT";

    const language = String(raw.language || defaults.language || "EN").trim().toUpperCase();
    const difficulty = String(raw.difficulty || defaults.difficulty || "MEDIUM").trim().toUpperCase();
    const nature = normalizeNature(raw.nature || defaults.nature || "");
    const status = String(raw.status || defaults.status || "APPROVED").trim().toUpperCase();

    // Preview-only numbering (never saved to DB text!)
    const ref = raw.ref || raw.qNo || raw.number || `Q${idx + 1}`;
    const baseText = stripLeadingQuestionNumber(raw.text || raw.question || raw.stem || "");
    const matchTableMd = formatMatchTableMarkdown(raw.matchTable || raw.columnMatch);
    const text = matchTableMd ? `${baseText}${baseText ? "\n\n" : ""}${matchTableMd}` : baseText;

    const subjectName = String(raw.subject || defaults.subject || "").trim();
    const matchedSubject = findSubject(subjectName);
    const chapterTitle = String(raw.chapter || defaults.chapter || "").trim();
    const topicTitle = String(raw.topic || defaults.topic || "").trim();
    const rawClasses = raw.classLevels ?? defaults.classLevels ?? (raw.class ? [raw.class] : null);
    const classLevels = Array.isArray(rawClasses)
      ? [...new Set(rawClasses.map((c) => String(c).trim()).filter((c) => c === "11" || c === "12"))]
      : [];
    const classLevel = raw.classLevel ?? raw.class ?? defaults.classLevel ?? classLevels[0] ?? profile.classLevel ?? null;
    const term = raw.term || defaults.term || profile.term || "";
    const funCategory = raw.arena || raw.categorySlug || raw.funCategory || defaults.arena || defaults.categorySlug || defaults.funCategory || "GENERAL_KNOWLEDGE";
    const spotlightSlug = normalizeSlug(raw.spotlight || raw.topicSlug || defaults.spotlight || "");

    // Options (always preserved in exact A, B, C, D order — never shuffled!)
    const rawOpts = Array.isArray(raw.options) ? raw.options : [];
    const options = OPTION_BASED_TYPES.has(type)
      ? rawOpts.map((o, oIdx) => {
          const fallbackKey = String.fromCharCode(65 + oIdx);
          if (typeof o === "string") {
            return {
              key: fallbackKey,
              text: o.trim(),
              media: { svg: "", base64: "", url: "", alt: `Option ${fallbackKey}` },
              uploadedAsset: null,
            };
          }
          const key = String(o.key || fallbackKey).trim().toUpperCase();
          return {
            key,
            text: String(o.text || o.label || "").trim(),
            media: normalizeMediaSpec(o),
            uploadedAsset: null,
          };
        })
      : [];

    // Correct answer normalization
    let correctOptions = [];
    if (Array.isArray(raw.correct)) {
      correctOptions = raw.correct.map((c) => String(c).trim().toUpperCase());
    } else if (typeof raw.correct === "string" && raw.correct.trim()) {
      correctOptions = raw.correct
        .split(/[,\s]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
    } else if (Array.isArray(raw.answer?.correctOptions)) {
      correctOptions = raw.answer.correctOptions.map((c) => String(c).trim().toUpperCase());
    }

    const numericValue =
      raw.numericAnswer ?? raw.answer?.numericValue ?? (typeof raw.correct === "number" ? raw.correct : null);
    const numericRange = raw.numericRange || raw.answer?.numericRange || null;
    const tolerance = raw.tolerance ?? raw.answer?.tolerance ?? null;
    const textAnswer = String(raw.modelAnswer || raw.answer?.textAnswer || "").trim();

    // Solution & media
    const solutionText = String(
      typeof raw.solution === "string" ? raw.solution : raw.solution?.text || ""
    ).trim();
    const solutionHint = String(
      raw.hint || (typeof raw.solution === "object" ? raw.solution?.hint : "") || ""
    ).trim();

    const questionMedia = normalizeMediaSpec(raw);
    const solutionMedia =
      typeof raw.solution === "object" && raw.solution
        ? normalizeMediaSpec(raw.solution)
        : normalizeMediaSpec(raw, "solution");

    const needsDiagram = Boolean(
      raw.needsDiagram ||
        (raw.diagramHint && !questionMedia.svg && !questionMedia.base64 && !questionMedia.url)
    );
    const diagramHint = String(raw.diagramHint || "").trim();

    // Marks & PYQ
    const marks = {
      positive: Number(raw.marks?.positive ?? defaults.marks?.positive ?? profile.marks?.positive ?? 4),
      negative: Number(raw.marks?.negative ?? defaults.marks?.negative ?? profile.marks?.negative ?? 1),
      partial: Number(raw.marks?.partial ?? defaults.marks?.partial ?? profile.marks?.partial ?? 0),
    };

    const flatPyq =
      raw.isPyq || raw.pyqYear || raw.year || raw.pyqExam || raw.examCode || raw.pyqShift || raw.pyqReference
        ? {
            isPyq: Boolean(raw.isPyq ?? true),
            examCode: raw.pyqExam || raw.examCode || "",
            year: raw.pyqYear ?? raw.year ?? null,
            shift: raw.pyqShift || raw.shift || "",
            reference: raw.pyqReference || raw.reference || "",
          }
        : null;
    const rawPyq = raw.pyq || raw.source || flatPyq || defaults.pyq || null;
    const pyq = rawPyq && (rawPyq.year || rawPyq.exam || rawPyq.examCode || rawPyq.isPyq || rawPyq.shift || rawPyq.reference)
      ? {
          isPyq: true,
          examCode: String(rawPyq.exam || rawPyq.examCode || profileId).toUpperCase(),
          year: rawPyq.year ? Number(rawPyq.year) : null,
          shift: String(rawPyq.shift || "").trim(),
          reference: String(rawPyq.reference || "").trim(),
        }
      : { isPyq: false, examCode: "", year: null, shift: "", reference: "" };

    const tags = Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
      : [];

    const matchedExamIds = matchExamIds(exams, profile.examCodes || []);

    // Passage linking
    const passageRef = String(raw.passageRef || "").trim();
    const explicitPassageId = String(raw.passageId || "").trim();
    const linkedPassage = passageRef ? passageMap.get(passageRef) || null : null;
    let passageOrder = null;
    if (passageRef || explicitPassageId) {
      const parsedOrd = Number(raw.passageOrder);
      if (Number.isInteger(parsedOrd) && parsedOrd >= 1) {
        passageOrder = parsedOrd;
      } else {
        const key = passageRef || explicitPassageId;
        const nextOrd = (passageOrderTracker.get(key) || 0) + 1;
        passageOrderTracker.set(key, nextOrd);
        passageOrder = nextOrd;
      }
    }

    // Per-card validation
    const errors = [];
    if (passageRef && !linkedPassage) {
      errors.push(`Unknown passageRef "${passageRef}" — define it in "passages" array`);
    }
    if (linkedPassage && linkedPassage.errors.length > 0) {
      errors.push(`Linked passage "${passageRef}" has errors: ${linkedPassage.errors[0]}`);
    }
    if (!text && !questionMedia.svg && !questionMedia.base64 && !questionMedia.url) {
      errors.push(needsDiagram ? "Needs diagram attached before saving" : "Question text or diagram required");
    }
    if (domain === "ACADEMIC" && !subjectName) {
      errors.push("Missing subject name");
    }
    if (domain === "ACADEMIC" && !chapterTitle) {
      errors.push("Missing chapter title");
    }
    if (OPTION_BASED_TYPES.has(type)) {
      if (options.length < 2) errors.push("At least 2 options required");
      if (SINGLE_CHOICE_TYPES.has(type) && correctOptions.length !== 1) {
        errors.push("Select exactly 1 correct option (A/B/C/D)");
      }
      if (type === "MULTIPLE_CORRECT" && correctOptions.length < 1) {
        errors.push("At least 1 correct option required");
      }
    } else if (NUMERIC_TYPES.has(type)) {
      const hasVal = numericValue !== null && numericValue !== "" && Number.isFinite(Number(numericValue));
      const hasRange = numericRange && numericRange.min !== undefined && numericRange.max !== undefined;
      if (!hasVal && !hasRange) errors.push("Numerical answer required");
    } else if (SUBJECTIVE_TYPES.has(type)) {
      if (!textAnswer && !solutionText && !solutionMedia.svg && !solutionMedia.base64 && !solutionMedia.url) {
        errors.push("Model answer or solution required for subjective question");
      }
    }

    return {
      index: idx,
      ref: String(ref),
      selected: errors.length === 0,
      profileId,
      domain,
      type,
      language: language === "BN" ? "BN" : "EN",
      difficulty: ["EASY", "MEDIUM", "HARD"].includes(difficulty) ? difficulty : "MEDIUM",
      nature,
      status: ["APPROVED", "DRAFT", "PENDING_REVIEW"].includes(status) ? status : "APPROVED",
      subjectName,
      matchedSubjectId: matchedSubject?._id || "",
      chapterTitle,
      topicTitle,
      classLevel,
      classLevels,
      term,
      funCategory,
      spotlightSlug,
      examIds: matchedExamIds,
      text,
      options,
      correctOptions,
      numericValue,
      numericRange,
      tolerance,
      textAnswer,
      solutionText,
      solutionHint,
      questionMedia,
      solutionMedia,
      uploadedQuestionAsset: null,
      uploadedSolutionAsset: null,
      needsDiagram,
      diagramHint,
      marks,
      pyq,
      tags,
      passageRef,
      passageTitle: linkedPassage?.title || "",
      passageId: explicitPassageId || "",
      passageOrder,
      errors,
      duplicate: null, // populated by bulk-check-duplicates
      uploadState: "idle", // idle | uploading | saved | skipped | error
      uploadError: "",
    };
  });

  return {
    schema: parsed.schema || QURIX_PACK_SCHEMA,
    title: parsed.title || defaults.chapter || "Qurix Code Pack",
    autoCreateSyllabus: parsed.autoCreateSyllabus ?? false,
    passages,
    items,
  };
};

/**
 * Builds the exact backend payload for `questionApi.create`.
 */
export const buildCodeItemPayload = (item, { subjectId, chapterId, topicSlug, passageId = null, statusOverride, allowDuplicate = false }) => {
  const questionAssets = [];
  if (item.uploadedQuestionAsset) questionAssets.push(item.uploadedQuestionAsset);
  else if (item.questionMedia?.url) {
    questionAssets.push({
      publicId: `ext_${Date.now()}_${item.index}`,
      secureUrl: item.questionMedia.url,
      altText: item.questionMedia.alt || "Question diagram",
    });
  }

  const solutionAssets = [];
  if (item.uploadedSolutionAsset) solutionAssets.push(item.uploadedSolutionAsset);
  else if (item.solutionMedia?.url) {
    solutionAssets.push({
      publicId: `ext_sol_${Date.now()}_${item.index}`,
      secureUrl: item.solutionMedia.url,
      altText: item.solutionMedia.alt || "Solution diagram",
    });
  }

  const payload = {
    domain: item.domain,
    type: item.type,
    language: item.language,
    difficulty: item.difficulty,
    status: statusOverride || item.status || "APPROVED",
    content: {
      text: stripLeadingQuestionNumber(item.text),
      assets: questionAssets,
    },
    solution: {
      content: {
        text: item.solutionText || "",
        assets: solutionAssets,
      },
      hint: item.solutionHint || "",
    },
    marks: {
      positive: Number(item.marks?.positive ?? 4),
      negative: Number(item.marks?.negative ?? 1),
      partial: Number(item.marks?.partial ?? 0),
      strategy: STRATEGY_FOR_TYPE(item.type),
    },
    allowDuplicate: Boolean(allowDuplicate),
    tags: item.tags || [],
    source: item.pyq?.isPyq
      ? {
          isPyq: true,
          examCode: item.pyq.examCode || null,
          year: item.pyq.year || null,
          shift: item.pyq.shift || null,
          reference: item.pyq.reference || "",
        }
      : { isPyq: false },
  };

  if (item.nature) payload.nature = item.nature;
  const resolvedPassageId = passageId || item.passageId || null;
  if (resolvedPassageId) {
    payload.passageId = resolvedPassageId;
    if (item.passageOrder) payload.passageOrder = Number(item.passageOrder);
  }

  if (item.domain === "ACADEMIC") {
    payload.subjectId = subjectId;
    payload.chapterId = chapterId;
    if (topicSlug) payload.topicSlug = topicSlug;
    payload.academic = {
      classLevels:
        Array.isArray(item.classLevels) && item.classLevels.length > 0
          ? item.classLevels
          : item.classLevel
            ? [String(item.classLevel)]
            : [],
      boardIds: [],
      examIds: Array.isArray(item.examIds) ? item.examIds : [],
      term: item.term || null,
    };
  } else {
    const rawCat = String(item.funCategory || "general-knowledge")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    payload.categorySlug = rawCat || "general-knowledge";
    const resolvedSpot = item.spotlightSlug || normalizeSlug(item.topicTitle || "");
    if (resolvedSpot) payload.topicSlug = resolvedSpot;
  }

  if (OPTION_BASED_TYPES.has(item.type)) {
    payload.options = item.options.map((o) => {
      const optAssets = [];
      if (o.uploadedAsset) optAssets.push(o.uploadedAsset);
      else if (o.media?.url) {
        optAssets.push({
          publicId: `ext_opt_${Date.now()}_${item.index}_${o.key}`,
          secureUrl: o.media.url,
          altText: o.media.alt || `Option ${o.key}`,
        });
      }
      return {
        key: o.key,
        content: { text: o.text || "", assets: optAssets },
      };
    });
    payload.answer = { correctOptions: item.correctOptions };
  } else if (NUMERIC_TYPES.has(item.type)) {
    const val = Number(item.numericValue);
    payload.numericConfig = {
      allowDecimal: item.type !== "INTEGER" && !Number.isInteger(val),
      decimalPlaces: item.type === "INTEGER" ? 0 : 2,
      allowNegative: Number.isFinite(val) && val < 0,
    };
    payload.answer = {
      numericValue: Number.isFinite(val) ? val : undefined,
      numericRange: item.numericRange || undefined,
      tolerance: item.tolerance ?? undefined,
    };
  } else {
    payload.answer = {
      textAnswer: item.textAnswer || item.solutionText || "",
    };
  }

  return payload;
};

export const buildPassagePayload = (passage, { subjectId = null, chapterId = null } = {}) => {
  const assets = [];
  if (passage.uploadedAsset) {
    assets.push({
      publicId: passage.uploadedAsset.publicId,
      secureUrl: passage.uploadedAsset.secureUrl || passage.uploadedAsset.url,
      role: "QUESTION_IMAGE",
      order: 0,
      width: passage.uploadedAsset.width ?? null,
      height: passage.uploadedAsset.height ?? null,
      sha256: passage.uploadedAsset.sha256 || null,
      phash: passage.uploadedAsset.phash || null,
      ocrText: passage.uploadedAsset.ocrText || "",
      altText: passage.uploadedAsset.altText || passage.media?.alt || "Passage diagram",
    });
  } else if (passage.media?.url) {
    assets.push({
      publicId: `ext_passage_${Date.now()}_${passage.index}`,
      secureUrl: passage.media.url,
      role: "QUESTION_IMAGE",
      order: 0,
      altText: passage.media.alt || "Passage diagram",
    });
  }

  return {
    title: passage.title,
    difficulty: passage.difficulty || "MEDIUM",
    language: passage.language || "EN",
    subjectId: subjectId || null,
    chapterId: subjectId && chapterId ? chapterId : null,
    translationGroupId: passage.translationGroupId || null,
    tags: passage.tags || [],
    content: {
      text: passage.text || "",
      assets,
    },
  };
};

export const makeAutoChapterPayload = (title, subjectId, classLevel) => ({
  subjectId,
  title: title.trim(),
  slug: normalizeSlug(title),
  classLevel: Number(classLevel) || 11,
  isActive: true,
});

export const makeAutoSubjectPayload = (name) => ({
  name: name.trim(),
  code: makeSubjectCode(name),
  slug: normalizeSlug(name),
  isActive: true,
});

export const SAMPLE_QURIX_PACK = {
  schema: QURIX_PACK_SCHEMA,
  title: "Basic Mathematics DPP — JEE Main PYQs",
  autoCreateSyllabus: false,
  defaults: {
    exam: "JEE_MAIN",
    subject: "Mathematics",
    chapter: "Basic Mathematics",
    topic: "Logarithms & Modulus",
    language: "EN",
    status: "APPROVED",
    marks: { positive: 4, negative: 1 },
  },
  passages: [
    {
      ref: "P1",
      title: "Logarithmic Inequality Comprehension",
      text: "Consider the function $f(x) = \\log_2(x^2 - 5x + 6)$ defined on its natural domain $D \\subset \\mathbb{R}$.",
      difficulty: "MEDIUM",
      tags: ["comprehension", "logarithms"],
    },
  ],
  questions: [
    {
      ref: "Q2",
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      nature: "CONCEPTUAL",
      pyq: { exam: "JEE_MAIN", year: 2025, shift: "24 Jan Shift 2" },
      text: "The number of real solution(s) of the equation $x^2 + 3x + 2 = \\min\\{|x - 3|, |x + 2|\\}$ is:",
      options: [
        { key: "A", text: "2" },
        { key: "B", text: "3" },
        { key: "C", text: "1" },
        { key: "D", text: "0" },
      ],
      correct: ["A"],
      solution: {
        text: "Compare $|x-3|$ and $|x+2|$: they meet at $x = \\frac{1}{2}$. For $x \\le -2$, $(x+1)(x+2) = -(x+2) \\Rightarrow x = -2$. For $-2 < x \\le \\frac{1}{2}$, $x + 1 = 1 \\Rightarrow x = 0$. For $x > \\frac{1}{2}$, no root lies in the interval. Hence **2 real solutions** ($x = -2, 0$).",
        hint: "Split intervals at $x = -2$, $x = 1/2$, and $x = 3$.",
      },
      tags: ["modulus", "quadratic", "pyq"],
    },
    {
      ref: "Q-Graph-Demo",
      type: "SINGLE_CORRECT",
      difficulty: "EASY",
      nature: "CONCEPTUAL",
      text: "From the velocity–time ($v$–$t$) graph shown below, what is the total displacement in $0$ to $4\\text{ s}$?",
      diagramSvg:
        '<svg viewBox="0 0 360 200" width="360" height="200"><rect width="360" height="200" fill="#ffffff"/><line x1="48" y1="165" x2="330" y2="165" stroke="#0f172a" stroke-width="2"/><line x1="48" y1="20" x2="48" y2="165" stroke="#0f172a" stroke-width="2"/><polygon points="48,165 180,55 312,165" fill="#dbeafe" stroke="#2563eb" stroke-width="2.5"/><text x="322" y="182" font-size="12" font-family="sans-serif" fill="#0f172a">t (s)</text><text x="12" y="28" font-size="12" font-family="sans-serif" fill="#0f172a">v (m/s)</text><text x="26" y="60" font-size="11" font-family="sans-serif" fill="#2563eb">10</text><text x="176" y="182" font-size="11" font-family="sans-serif" fill="#0f172a">2</text><text x="308" y="182" font-size="11" font-family="sans-serif" fill="#0f172a">4</text></svg>',
      diagramAlt: "Velocity vs Time triangular graph",
      options: [
        { key: "A", text: "$10\\text{ m}$" },
        { key: "B", text: "$20\\text{ m}$" },
        { key: "C", text: "$40\\text{ m}$" },
        { key: "D", text: "$5\\text{ m}$" },
      ],
      correct: ["B"],
      solution: {
        text: "Displacement = Area under $v$–$t$ graph = $\\frac{1}{2} \\times \\text{base} \\times \\text{height} = \\frac{1}{2} \\times 4 \\times 10 = 20\\text{ m}$.",
      },
      tags: ["kinematics", "graph"],
    },
    {
      ref: "Q-Passage-1",
      passageRef: "P1",
      passageOrder: 1,
      type: "SINGLE_CORRECT",
      difficulty: "MEDIUM",
      nature: "CONCEPTUAL",
      text: "Based on the passage, the natural domain $D$ of $f(x)$ is:",
      options: [
        { key: "A", text: "$(-\\infty, 2) \\cup (3, \\infty)$" },
        { key: "B", text: "$(2, 3)$" },
        { key: "C", text: "$[2, 3]$" },
        { key: "D", text: "$\\mathbb{R} \\setminus \\{2, 3\\}$" },
      ],
      correct: ["A"],
      solution: {
        text: "**Step 1:** Require $x^2 - 5x + 6 > 0 \\Rightarrow (x - 2)(x - 3) > 0$.\n\n**Step 2:** Hence $x \\in (-\\infty, 2) \\cup (3, \\infty)$. Option **(A)**.",
      },
      tags: ["domain", "passage"],
    },
  ],
};
