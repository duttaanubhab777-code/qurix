/**
 * Qurix Smart Question Parser
 * ---------------------------------------------------------------
 * OCR / PDF / পেস্ট করা টেক্সট থেকে প্রশ্ন, অপশন, উত্তর, সলিউশন ও প্রশ্নের ধরন বের করে।
 * কোনো বাইরের লাইব্রেরি লাগে না, তাই ক্লায়েন্ট ও সার্ভার — দুই জায়গায় একই লজিক চলে।
 *
 * Supports:
 *  - 1.  /  1)  /  Q1.  /  Q.1  /  Question 1  /  প্রশ্ন ১  /  ১।  numbering
 *  - (A) (B) (C) (D)  /  A) B)  /  A. B.  /  (a) (b)  /  (1) (2) (3) (4)  options
 *  - same-line options  "(A) 5  (B) 6  (C) 7  (D) 8"
 *  - multi-line options
 *  - Answer keys: "Ans: B", "Answer: (A, C)", "Correct Option: 2", "উত্তর: খ", "Ans. 4.5"
 *  - Solution blocks: "Sol.", "Solution:", "Explanation:", "সমাধান:"
 *  - Auto type detection: MCQ, MSQ, Assertion-Reason, Matrix Match, True/False,
 *    Numerical, Integer, Short, Long answer
 */

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const BN_LETTERS = { ক: "A", খ: "B", গ: "C", ঘ: "D", ঙ: "E", চ: "F" };

const toAsciiDigits = (value = "") =>
  String(value).replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

const collapse = (value = "") => String(value).replace(/[ \t\u00a0]+/g, " ").trim();

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];

const STANDARD_ASSERTION_REASON_OPTIONS = [
  "Both Assertion (A) and Reason (R) are true and Reason (R) is the correct explanation of Assertion (A).",
  "Both Assertion (A) and Reason (R) are true but Reason (R) is NOT the correct explanation of Assertion (A).",
  "Assertion (A) is true but Reason (R) is false.",
  "Assertion (A) is false but Reason (R) is true.",
];

/* ------------------------------------------------------------------ */
/* 1. Pre-cleaning                                                    */
/* ------------------------------------------------------------------ */

const NOISE_LINE_PATTERNS = [
  /^\s*page\s+\d+(\s+of\s+\d+)?\s*$/i,
  /^\s*[-–—]\s*\d{1,3}\s*[-–—]\s*$/, // স্পষ্ট পেজ মার্কার (যেমন "- 12 -")
  /^\s*space for rough work\s*$/i,
  /^\s*rough work\s*$/i,
  /^\s*(?:www\.|https?:\/\/)\S+\s*$/i,
  /^\s*master\s+ncert\s+with\s+pw\s+books\s+app(?:\s+(?:jee|neet))?\s*$/i,
  /^\s*(?:physics\s+wallah|pw\s+books\s+app|scan\s+qr(?:\s+code)?|join\s+telegram(?:\s+channel)?)\s*$/i,
  /^\s*(?:jee|neet)\s*$/i,
  /^\s*:\s*practice\s+sheet\s*$/i,
];

const INLINE_WATERMARK_PATTERNS = [
  /\bMaster\s+NCERT\s+with\s+PW\s+Books\s+APP(?:\s+(?:JEE|NEET))?\b/gi,
  /\bPW\s+Books\s+APP(?:\s+(?:JEE|NEET))?\b/gi,
  /\bPhysics\s+Wallah(?:\s+App)?\b/gi,
  /\bScan\s+QR(?:\s+Code)?\b/gi,
  /\bJoin\s+Telegram(?:\s+Channel)?\b/gi,
  /\bDownload\s+(?:the\s+)?(?:PW|Physics\s+Wallah|Allen|Unacademy)\s+App\b/gi,
  /\b(?:Physics|Chemistry|Mathematics|Maths|Biology)\s+[\w\s]{2,40}?\s*:\s*Practice\s+Sheet\b/gi,
  /:\s*Practice\s+Sheet\b/gi,
];

const fixPdfLigaturesAndSpacing = (text = "") =>
  String(text)
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/ﬀ/g, "ff")
    .replace(/ﬃ/g, "ffi")
    .replace(/ﬄ/g, "ffl")
    .replace(/\bfl\s+ux\b/gi, "flux")
    .replace(/\bfi\s+eld\b/gi, "field")
    .replace(/\bfl\s+uid\b/gi, "fluid")
    .replace(/\bfl\s+ow\b/gi, "flow")
    .replace(/\bdi\s+ff/gi, "diff")
    .replace(/\bef\s+fi\s+c/gi, "effic")
    .replace(/\bco\s+ef\s+fi/gi, "coeffi")
    .replace(/\bfi\s+nd\b/gi, "find")
    .replace(/\bsigni\s+fi\s+cant\b/gi, "significant")
    .replace(/(\d+)\.[ \t]+(\d+)/g, "$1.$2")
    .replace(/\bP\s+a\b/g, "Pa");

export const cleanRawText = (rawText = "") => {
  let normalized = fixPdfLigaturesAndSpacing(rawText)
    .replace(/\r\n?/g, "\n")
    .replace(/\u00ad/g, "") // soft hyphen
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  for (const re of INLINE_WATERMARK_PATTERNS) {
    normalized = normalized.replace(re, " ");
  }

  // Split inline "Q13 In an..." / "Q.14 The..." markers onto their own line so single-line PDF dumps split cleanly
  normalized = normalized.replace(
    /([^\n\s])([ \t]+)(Q(?:uestion)?\.?[ \t]*\d{1,3}[ \t]*[\.):\-]?[ \t]+(?=[A-Z0-9(\[\"$“‘√\u0980-\u09FF'"]|Match|Find|In|The|A|An|If|Two|Which|What|When|Calculate|Determine))/g,
    "$1\n$3"
  );

  // Join standalone question-number lines (e.g. "Q1.\nWhat is..." or "1.\nWhat is...") with the stem line
  normalized = normalized.replace(
    /(^|\n)[ \t]*((?:Q(?:uestion)?\.?[ \t]*|প্রশ্ন[ \t]*)\(?[0-9০-৯]{1,3}\)?[ \t]*[\.):।\-]?)[ \t]*\n+[ \t]*(?=\S)/gi,
    "$1$2 "
  );
  normalized = normalized.replace(
    /(^|\n)[ \t]*([0-9০-৯]{1,2}[\.)।])[ \t]*\n+[ \t]*(?=\S)/g,
    "$1$2 "
  );

  const lines = normalized
    .split("\n")
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trimEnd());

  const kept = [];
  for (const line of lines) {
    if (NOISE_LINE_PATTERNS.some((re) => re.test(line))) continue;
    kept.push(line);
  }

  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
};

/* ------------------------------------------------------------------ */
/* 2. Splitting text into question blocks                              */
/* ------------------------------------------------------------------ */

const QUESTION_MARKER_STYLES = [
  {
    id: "q-prefix",
    re: /^[ \t]*(?:Q(?:uestion)?\.?[ \t]*|প্রশ্ন[ \t]*)\(?([0-9০-৯]{1,3})\)?[ \t]*[\.\):।\-]?[ \t]+(?=\S)/i,
  },
  { id: "dot", re: /^[ \t]*([0-9০-৯]{1,3})[ \t]*[\.।][ \t]+(?=\S)/ },
  { id: "paren", re: /^[ \t]*([0-9০-৯]{1,3})[ \t]*\)[ \t]+(?=\S)/ },
];

const findMarkers = (lines, style) => {
  const markers = [];
  lines.forEach((line, lineIdx) => {
    const m = line.match(style.re);
    if (m) {
      markers.push({
        lineIdx,
        number: Number(toAsciiDigits(m[1])),
        length: m[0].length,
        styleId: style.id,
      });
    }
  });
  return markers;
};

/**
 * Checks whether a candidate marker chain looks like a tightly-packed numeric
 * option list (e.g. "1) Mercury\n2) Venus\n3) Earth\n4) Mars") rather than
 * actual question headers.
 */
const looksLikeNumericOptionList = (chain) => {
  if (chain.length < 2 || chain.length > 6) return false;
  if (chain.some((m) => m.styleId === "q-prefix")) return false;
  if (chain[0].number > 4) return false;
  let singleLineGaps = 0;
  for (let i = 1; i < chain.length; i += 1) {
    if (chain[i].lineIdx - chain[i - 1].lineIdx === 1) {
      singleLineGaps += 1;
    }
  }
  return singleLineGaps === chain.length - 1;
};

/**
 * যেকোনো নম্বর (যেমন ১ বা ৩১) থেকে ক্রমে বাড়ছে এমন সবচেয়ে ভালো চেইন বেছে নেয়,
 * যাতে ৩-এর ওপর থেকে শুরু হওয়া পেপার ঠিকভাবে ভাগ হয় কিন্তু অপশনের "1) 2) 3) 4)"
 * ভুল করে প্রশ্ন হিসেবে ধরা না পড়ে।
 */
const looksLikeAnswerKeyChain = (chain, lines = []) => {
  if (!lines.length || chain.length < 3) return false;
  let shortBodyCount = 0;
  for (let i = 0; i < chain.length; i += 1) {
    const m = chain[i];
    const nextLineIdx = i + 1 < chain.length ? chain[i + 1].lineIdx : m.lineIdx + 1;
    const lineSpan = nextLineIdx - m.lineIdx;
    const remainder = (lines[m.lineIdx] || "").slice(m.length).trim();
    if (lineSpan <= 2 && remainder.length <= 16) {
      shortBodyCount += 1;
    }
  }
  return shortBodyCount / chain.length >= 0.8;
};

const pickSequentialChain = (markers, lines = []) => {
  let best = [];

  for (let start = 0; start < markers.length; start += 1) {
    const first = markers[start];
    if (first.number < 1) continue;

    const chain = [first];
    let expected = first.number + 1;
    for (let i = start + 1; i < markers.length; i += 1) {
      const num = markers[i].number;
      const maxJump = markers[i].styleId === "q-prefix" ? 3 : 1;
      if (num >= expected && num <= expected + maxJump) {
        chain.push(markers[i]);
        expected = num + 1;
      }
    }

    // ৩-এর ওপর থেকে শুরু হলে (q-prefix ছাড়া) অন্তত ২টি ক্রমিক প্রশ্ন থাকতে হবে
    if (chain.length === 1 && first.number > 3 && first.styleId !== "q-prefix") {
      continue;
    }

    if (looksLikeNumericOptionList(chain) || looksLikeAnswerKeyChain(chain, lines)) {
      continue;
    }

    if (chain.length > best.length) {
      best = chain;
    }
  }

  return best;
};

const mergeMarkersByLine = (lines, styles) => {
  const byLine = new Map();
  for (const style of styles) {
    for (const marker of findMarkers(lines, style)) {
      if (!byLine.has(marker.lineIdx)) byLine.set(marker.lineIdx, marker);
    }
  }
  return [...byLine.values()].sort((a, b) => a.lineIdx - b.lineIdx);
};

export const splitIntoQuestionBlocks = (text) => {
  const lines = text.split("\n");
  const [qPrefix, dot, paren] = QUESTION_MARKER_STYLES;

  // "1.", "Q3." ও "4)" মিশে থাকলেও ধরার জন্য কয়েকটি কম্বিনেশন চেষ্টা করে সবচেয়ে লম্বা চেইন নিই
  // (সমান হলে কম স্টাইলের কম্বিনেশন জেতে, যাতে অপশনের "1) 2)" ভুল করে প্রশ্ন না ধরা হয়)
  const combos = [
    [qPrefix, dot],
    [qPrefix, paren],
    [qPrefix, dot, paren],
  ];
  let best = { chain: [] };
  for (const combo of combos) {
    const chain = pickSequentialChain(mergeMarkersByLine(lines, combo), lines);
    if (chain.length > best.chain.length) best = { chain };
  }

  // কোনো নম্বর পাওয়া না গেলে ফাঁকা লাইন দিয়ে ভাগ করি
  if (best.chain.length < 1) {
    return text
      .split(/\n\s*\n/)
      .map((b) => ({ number: null, body: b.trim() }))
      .filter((b) => b.body.length > 8);
  }

  const blocks = [];
  best.chain.forEach((marker, i) => {
    const startLine = marker.lineIdx;
    const endLine = i + 1 < best.chain.length ? best.chain[i + 1].lineIdx : lines.length;
    const slice = lines.slice(startLine, endLine);
    slice[0] = slice[0].slice(marker.length);
    blocks.push({ number: marker.number, body: slice.join("\n").trim() });
  });

  return blocks.filter((b) => b.body.length > 3);
};

/* ------------------------------------------------------------------ */
/* 3. Extract answer + solution from a block                           */
/* ------------------------------------------------------------------ */

const ANSWER_LINE_RE =
  /(?:^|\n)[ \t]*(?:correct[ \t]+(?:answer|option|choice)|answer[ \t]*key|answer|ans|উত্তর|সঠিক[ \t]+উত্তর)[ \t]*[:.\-–=][ \t]*([^\n]+)/i;

const SOLUTION_START_RE =
  /(?:^|\n)[ \t]*(?:(?:solution|sol|explanation|hint|সমাধান|ব্যাখ্যা)[ \t]*[:.\-–][ \t]*|(?:solution|explanation|সমাধান|ব্যাখ্যা)[ \t]*(?=\n|$))/i;

const normalizeAnswerToken = (token = "") => {
  const t = toAsciiDigits(String(token).trim());
  if (BN_LETTERS[t]) return BN_LETTERS[t];
  if (/^[a-fA-F]$/.test(t)) return t.toUpperCase();
  if (/^[1-6]$/.test(t)) return OPTION_LETTERS[Number(t) - 1];
  return null;
};

const extractAnswerAndSolution = (body) => {
  let working = body;
  let solutionText = "";
  let answerRaw = "";

  const solMatch = working.match(SOLUTION_START_RE);
  if (solMatch && solMatch.index !== undefined) {
    solutionText = working.slice(solMatch.index + solMatch[0].length).trim();
    working = working.slice(0, solMatch.index).trim();
  }

  const ansMatch = working.match(ANSWER_LINE_RE);
  if (ansMatch && ansMatch.index !== undefined) {
    answerRaw = ansMatch[1].trim();
    working = (
      working.slice(0, ansMatch.index) + working.slice(ansMatch.index + ansMatch[0].length)
    ).trim();
  } else if (solutionText) {
    // সলিউশনের ভেতরেই "Ans: B" থাকতে পারে
    const inner = solutionText.match(ANSWER_LINE_RE);
    if (inner) answerRaw = inner[1].trim();
  }

  return { stemAndOptions: working, answerRaw, solutionText };
};

const parseAnswerRaw = (answerRaw) => {
  if (!answerRaw) return { letters: [], numeric: null, text: "" };

  const cleaned = toAsciiDigits(answerRaw).replace(/[\[\]{}]/g, "").trim();

  // "A, C" / "(A)(C)" / "A & C" / "AC" / "(1,3)"
  const letterCandidates = cleaned
    .replace(/\band\b/gi, ",")
    .split(/[\s,;&\/()\-]+/)
    .filter(Boolean);

  const allLettersOrIdx =
    letterCandidates.length > 0 &&
    letterCandidates.every((tok) => normalizeAnswerToken(tok) !== null);

  if (allLettersOrIdx) {
    const letters = [...new Set(letterCandidates.map(normalizeAnswerToken))];
    return { letters, numeric: null, text: cleaned };
  }

  // একটি স্ট্রিংয়ে "AC" বা "BD" লেখা
  if (/^[A-Fa-f]{2,6}$/.test(cleaned)) {
    return {
      letters: [...new Set(cleaned.toUpperCase().split(""))],
      numeric: null,
      text: cleaned,
    };
  }

  const numMatch = cleaned.match(/^[-+−]?\d+(?:\.\d+)?(?:\s*[eE][-+]?\d+)?/);
  if (numMatch) {
    const numeric = Number(numMatch[0].replace("−", "-").replace(/\s+/g, ""));
    if (Number.isFinite(numeric)) {
      const unit = cleaned.slice(numMatch[0].length).trim().slice(0, 30);
      return { letters: [], numeric, text: cleaned, unit };
    }
  }

  return { letters: [], numeric: null, text: cleaned };
};

/* ------------------------------------------------------------------ */
/* 4. Option detection                                                 */
/* ------------------------------------------------------------------ */

const isSequentialFrom = (keys, sequence) => {
  if (keys.length < 2) return false;
  const startIdx = sequence.indexOf(keys[0]);
  if (startIdx !== 0) return false;
  return keys.every((k, i) => sequence[i] === k);
};

const longestSequentialRun = (found, sequence) => {
  // found: [{key, index, end}]
  // শেষ থেকে শুরু A (বা 1) পর্যন্ত যাওয়া সবচেয়ে লম্বা ক্রমিক রান বেছে নেয়
  let best = [];
  for (let i = 0; i < found.length; i += 1) {
    if (found[i].key !== sequence[0]) continue;
    const run = [found[i]];
    let next = 1;
    for (let j = i + 1; j < found.length; j += 1) {
      if (found[j].key === sequence[next]) {
        run.push(found[j]);
        next += 1;
      }
    }
    if (run.length >= best.length) best = run;
  }
  return best;
};

const detectOptionRun = (text) => {
  const letterSeq = OPTION_LETTERS;
  const digitSeq = ["1", "2", "3", "4", "5", "6"];

  const styles = [
    {
      // (A) (B) অথবা (a) (b)
      re: /(?:^|[\s,;])\(([A-Fa-f])\)[ \t]*/g,
      map: (k) => k.toUpperCase(),
      seq: letterSeq,
    },
    {
      // লাইনের শুরুতে A) বা A.
      re: /(?:^|\n)[ \t]*\(?([A-Fa-f])[\.\)][ \t]+/g,
      map: (k) => k.toUpperCase(),
      seq: letterSeq,
    },
    {
      // বাংলা (ক) (খ) (গ) (ঘ)
      re: /(?:^|[\s,;])\(?([কখগঘঙচ])[\.\)][ \t]*/g,
      map: (k) => BN_LETTERS[k],
      seq: letterSeq,
    },
    {
      // (1) (2) (3) (4)
      re: /(?:^|[\s,;])\(([1-6১-৬])\)[ \t]*/g,
      map: (k) => toAsciiDigits(k),
      seq: digitSeq,
    },
    {
      // লাইনের শুরুতে 1) 2) 3) 4)
      re: /(?:^|\n)[ \t]*([1-6১-৬])[\)][ \t]+/g,
      map: (k) => toAsciiDigits(k),
      seq: digitSeq,
    },
  ];

  const MATRIX_PAIR_FOLLOW_RE =
    /^[ \t]*(?:[-–—→=:]+[ \t]*\(?(?:I{1,3}|IV|V|VI|P|Q|R|S)\)?|[-–—→=:]+[ \t]*\([1-6]\)|[ \t]+[-–—→=:]+[ \t]+[1-6])(?=\b|[\s,;.)]|$)/i;

  for (const style of styles) {
    const found = [];
    let m;
    style.re.lastIndex = 0;
    while ((m = style.re.exec(text)) !== null) {
      const key = style.map(m[1]);
      const markerStart = m.index + (m[0].length - m[0].trimStart().length);
      const markerEnd = m.index + m[0].length;
      const after = text.slice(markerEnd, markerEnd + 24);
      // Skip inner Matrix Match pair markers like "(B) - (I)," or "(C) - (II)"
      if (style.seq === letterSeq && MATRIX_PAIR_FOLLOW_RE.test(after)) {
        continue;
      }
      found.push({ key, index: markerStart, end: markerEnd });
    }
    if (found.length < 2) continue;

    const run = longestSequentialRun(found, style.seq);
    const keys = run.map((r) => r.key);
    if (run.length >= 2 && isSequentialFrom(keys, style.seq)) {
      return { run, numericStyle: style.seq === digitSeq };
    }
  }
  return null;
};

const buildOptions = (text, detected) => {
  const { run, numericStyle } = detected;
  const firstStart = run[0].index;
  const stem = text.slice(0, firstStart).trim();

  const options = run.map((marker, i) => {
    const endIdx = i + 1 < run.length ? run[i + 1].index : text.length;
    const raw = text.slice(marker.end, endIdx);
    return {
      key: numericStyle ? OPTION_LETTERS[Number(marker.key) - 1] : marker.key,
      text: collapse(raw.replace(/\n+/g, " ")),
    };
  });

  // কী ডুপ্লিকেট থাকলে ছেঁটে দিই
  const seen = new Set();
  const uniq = options.filter((o) => {
    if (seen.has(o.key)) return false;
    seen.add(o.key);
    return true;
  });

  return { stem, options: uniq.slice(0, 6) };
};

/* ------------------------------------------------------------------ */
/* 5. Type detection                                                   */
/* ------------------------------------------------------------------ */

const RE_ASSERTION = /\bassertion\b[\s\S]{0,400}\breason\b|\bstatement[\s-]*(?:i|1)\b[\s\S]{0,600}\bstatement[\s-]*(?:ii|2)\b|দাবি[\s\S]{0,200}কারণ|বিবৃতি/i;
const RE_MATRIX = /match\s+(?:the\s+)?(?:following|column|list)|column[\s-]*(?:i|1|a)\b[\s\S]{0,400}column[\s-]*(?:ii|2|b)\b|list[\s-]*(?:i|1)\b[\s\S]{0,400}list[\s-]*(?:ii|2)\b|মিলিয়ে/i;
const RE_MULTI = /one or more|more than one|multiple correct|correct (?:statement|option|answer)s?\s*\(s\)|which of the following (?:are|is\/are|is\s*\/\s*are)|সঠিক (?:বিবৃতি|উত্তর)গুলি|এক বা একাধিক/i;
const RE_TRUE_FALSE = /true\s*(?:or|\/)\s*false|state whether.*(?:true|false)|সত্য\s*(?:বা|না|\/)\s*মিথ্যা|সত্য\s+অথবা\s+মিথ্যা/i;
const RE_INTEGER = /nearest integer|integer(?:\s+type)?|single[\s-]digit|answer is an integer|পূর্ণসংখ্যা/i;
const RE_NUMERICAL = /numerical value|correct (?:up )?to\s+(?:\w+\s+)?decimal|upto\s+\w+\s+decimal|round(?:ed)? off to|to the second decimal|দশমিক/i;
const RE_LONG_VERB = /\b(?:derive|prove|explain in detail|discuss|describe|deduce|show that|with (?:a )?(?:neat )?diagram|write (?:a )?short note)\b|প্রমাণ কর|ব্যাখ্যা কর|বর্ণনা কর|আলোচনা কর/i;
const RE_BLANKS = /_{3,}|\.{4,}|\bfill in the blanks?\b|শূন্যস্থান/i;

const countWords = (text = "") => collapse(text).split(" ").filter(Boolean).length;

const detectMarks = (text = "") => {
  const asciiText = toAsciiDigits(text);
  const patterns = [
    /\[\s*(\d+(?:\.\d+)?)\s*(?:marks?|m)?\s*\]\s*$/i,
    /\(\s*(\d+(?:\.\d+)?)\s*marks?\s*\)/i,
    /(\d+(?:\.\d+)?)\s*marks?\b/i,
    /(\d+(?:\.\d+)?)\s*নম্বর/,
  ];
  for (const re of patterns) {
    const m = asciiText.match(re);
    if (m) {
      const val = Number(m[1]);
      if (val > 0 && val <= 20) return val;
    }
  }
  return null;
};

const detectLanguage = (text = "") => {
  const letters = text.match(/[A-Za-z\u0980-\u09FF]/g) || [];
  if (letters.length === 0) return "EN";
  const bn = letters.filter((c) => /[\u0980-\u09FF]/.test(c)).length;
  return bn / letters.length > 0.35 ? "BN" : "EN";
};

const detectType = ({ stem, options, letters, numeric, marks, hasAnswerRaw }) => {
  const haystack = `${stem}\n${options.map((o) => o.text).join("\n")}`;

  if (options.length >= 2) {
    const optionTexts = options.map((o) => o.text.trim().toLowerCase());
    const isTF =
      options.length === 2 &&
      optionTexts.some((t) => /^(true|সত্য)\b/.test(t)) &&
      optionTexts.some((t) => /^(false|মিথ্যা)\b/.test(t));
    if (isTF) return "TRUE_FALSE";
    if (RE_ASSERTION.test(haystack)) return "ASSERTION_REASON";
    if (RE_MATRIX.test(haystack)) return "MATRIX_MATCH";
    if (letters.length > 1 || RE_MULTI.test(stem)) return "MULTIPLE_CORRECT";
    return "SINGLE_CORRECT";
  }

  if (RE_ASSERTION.test(stem) && /\breason\b|কারণ/i.test(stem)) return "ASSERTION_REASON";
  if (RE_TRUE_FALSE.test(stem)) return "TRUE_FALSE";

  if (numeric !== null) {
    if (RE_NUMERICAL.test(stem)) return "NUMERICAL";
    if (RE_INTEGER.test(stem) || Number.isInteger(numeric)) return "INTEGER";
    return "NUMERICAL";
  }
  if (RE_INTEGER.test(stem) && !hasAnswerRaw) return "INTEGER";
  if (RE_NUMERICAL.test(stem) && !hasAnswerRaw) return "NUMERICAL";

  const words = countWords(stem);
  if (marks !== null && marks >= 4) return "LONG_ANSWER";
  if (RE_LONG_VERB.test(stem) && words >= 25) return "LONG_ANSWER";
  if (words >= 70) return "LONG_ANSWER";
  return "SHORT_ANSWER";
};


/* ------------------------------------------------------------------ */
/* 5b. PYQ tag extraction & Physics auto-LaTeX normalization          */
/* ------------------------------------------------------------------ */

const PYQ_EXAM_MAP = [
  { re: /\bjee[\s-]*main(?:s)?\b/i, code: "JEE_MAIN" },
  { re: /\bjee[\s-]*adv(?:anced|\.)?\b/i, code: "JEE_ADVANCED" },
  { re: /\bwbjee\b/i, code: "WBJEE" },
  { re: /\bneet(?:\s*\(ug\))?\b/i, code: "NEET" },
  { re: /\bbitsat\b/i, code: "BITSAT" },
  { re: /\bgate\b/i, code: "GATE" },
  { re: /\bcbse\b/i, code: "CBSE" },
  { re: /\bwbchse\b/i, code: "WBCHSE" },
  { re: /\bmht[\s-]*cet\b/i, code: "MHT_CET" },
  { re: /\bcomedk\b/i, code: "COMEDK" },
  { re: /\bcuet\b/i, code: "CUET" },
  { re: /\bkvpy\b/i, code: "KVPY" },
  { re: /\bnda\b/i, code: "NDA" },
];

const PYQ_EXAM_PREFIX =
  "(?:JEE[\\s-]*(?:Main(?:s)?|Adv(?:anced|\\.)?)|WBJEE|NEET(?:\\s*\\(UG\\))?|BITSAT|GATE|CBSE|WBCHSE|MHT[\\s-]*CET|COMEDK|CUET|KVPY|NDA)";

const PYQ_BRACKET_RE = new RegExp(
  `\\[\\s*(${PYQ_EXAM_PREFIX}[^\\]\\n]{0,60}?\\b(19[89]\\d|20\\d\\d)\\b[^\\]\\n]{0,60}?)\\s*\\]`,
  "i"
);
const PYQ_PAREN_RE = new RegExp(
  `\\(\\s*(${PYQ_EXAM_PREFIX}[^)\\n]{0,60}?\\b(19[89]\\d|20\\d\\d)\\b[^)\\n]{0,60}?)\\s*\\)`,
  "i"
);

const extractPyqMetadata = (text = "") => {
  const m = String(text).match(PYQ_BRACKET_RE) || String(text).match(PYQ_PAREN_RE);
  if (!m) {
    return { cleanedText: text, pyq: { isPyq: false } };
  }

  const reference = collapse(m[1]);
  const year = Number(m[2]);
  let examCode = null;
  for (const entry of PYQ_EXAM_MAP) {
    if (entry.re.test(reference)) {
      examCode = entry.code;
      break;
    }
  }

  const afterYearIdx = reference.indexOf(String(year));
  let shift = null;
  if (afterYearIdx >= 0) {
    const tail = reference
      .slice(afterYearIdx + 4)
      .replace(/^[,;:\-–—\s]+/, "")
      .replace(/[()]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (tail) shift = tail.slice(0, 60);
  }

  const cleanedText = (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length))
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  return {
    cleanedText,
    pyq: {
      isPyq: true,
      examCode,
      year: Number.isFinite(year) ? year : null,
      shift,
      reference,
    },
  };
};

const DIM_FORMULA_RE =
  /(\[\s*)?((?:[MLTAIK](?:\s*(?:[-−–+]?\s*\d+(?:\s*\/\s*\d+)?|[a-zP-S]))?)(?:\s*[MLTAIK](?:\s*(?:[-−–+]?\s*\d+(?:\s*\/\s*\d+)?|[a-zP-S]))?){1,4})(\s*\])?/g;

const formatDimensionalFormulas = (s) =>
  s.replace(DIM_FORMULA_RE, (full, openB, body, closeB) => {
    const tokens =
      body.trim().match(/[MLTAIK](?:\s*(?:[-−–+]?\s*\d+(?:\s*\/\s*\d+)?|[a-zP-S]))?/g) || [];
    if (tokens.length < 2) return full;
    const hasNumericExp = tokens.some((t) => /[-−–+]?\s*\d+/.test(t));
    const hasBracket = Boolean(openB && closeB);
    const has3VarExp = tokens.length >= 3 && tokens.every((t) => /^[MLTAIK]\s*[a-zP-S]$/.test(t));
    if (!hasNumericExp && !(hasBracket && tokens.some((t) => /[a-zP-S]$/.test(t))) && !has3VarExp) {
      return full;
    }
    const formatted = tokens
      .map((t) => {
        const mm = t.match(/^([MLTAIK])\s*([-−–+]?\s*\d+(?:\s*\/\s*\d+)?|[a-zP-S])?$/);
        if (!mm) return t;
        if (!mm[2]) return mm[1];
        const exp = mm[2].replace(/\s+/g, "").replace(/[−–]/g, "-");
        return `${mm[1]}^{${exp}}`;
      })
      .join(" ");
    const inner = hasBracket ? `[${formatted}]` : formatted;
    return `$${inner}$`;
  });

const formatPhysicsAndMathLatex = (text = "") => {
  if (!text) return "";
  let s = formatDimensionalFormulas(String(text));

  // Convert spaced SI unit negative exponents like "N sm -2", "N s m -2", "m s -2", "kg m -3"
  s = s.replace(/\bN\s*s\s*m\s*[-−–]\s*(\d+)\b/g, "$N\\,s\\,m^{-$1}$");
  s = s.replace(/\bN\s*sm\s*[-−]\s*(\d+)\b/g, "$N\\,s\\,m^{-$1}$");
  s = s.replace(/\bkg\s*m\s*[-−–]\s*(\d+)\b/g, "$kg\\,m^{-$1}$");
  s = s.replace(/\bm\s*s\s*[-−–]\s*(\d+)\b/g, "$m\\,s^{-$1}$");

  // Standalone SI unit negative exponents like "s −1", "m –2" (skip already-$...$ blocks)
  const parts = s.split(/(\$[^$]+\$)/g);
  s = parts
    .map((part) => {
      if (part.startsWith("$") && part.endsWith("$")) return part;
      return part
        .replace(
          /\b(m\/s|cm|mm|km|Hz|Pa|N|J|W|kg|s|m|g|A|K|mol)\s+([-−–]\d+)\b/g,
          (_, unit, exp) => `$${unit}^{${exp.replace(/[−–]/g, "-")}}$`
        )
        .replace(
          /\b([A-Za-z])\s+([-−–]?\d+\/\d+)\b/g,
          (_, base, exp) => `$${base}^{${exp.replace(/[−–]/g, "-")}}$`
        );
    })
    .join("");

  return s;
};

const MATRIX_HEADER_PAIR_RE =
  /(List\s*[-–]?\s*(?:I|1)|Column\s*[-–]?\s*(?:I|1|A))\s+(List\s*[-–]?\s*(?:II|2)|Column\s*[-–]?\s*(?:II|2|B))\b/i;

const MATRIX_TRAILING_RE =
  /\s+(?=(?:Choose\s+the\s+correct|Select\s+the\s+correct|Match\s+the\s+following|Codes?\s*:))/i;

const formatMatrixListTable = (stem = "") => {
  if (!stem || stem.includes("| --- |")) return stem;
  if (!RE_MATRIX.test(stem)) return stem;

  let intro = "";
  let body = stem;
  let h1 = /column/i.test(stem) ? "Column - I" : "List - I";
  let h2 = /column/i.test(stem) ? "Column - II" : "List - II";

  const hm = stem.match(MATRIX_HEADER_PAIR_RE);
  if (hm) {
    h1 = hm[1].replace(/\s+/g, " ").trim();
    h2 = hm[2].replace(/\s+/g, " ").trim();
    intro = stem.slice(0, hm.index).trim();
    body = stem.slice(hm.index + hm[0].length).trim();
  }

  let trailing = "";
  const tm = body.match(MATRIX_TRAILING_RE);
  if (tm) {
    trailing = body.slice(tm.index).trim();
    body = body.slice(0, tm.index).trim();
  }

  const leftLetters = ["A", "B", "C", "D", "E"];
  const tryExtractRows = (isParen) => {
    const leftPositions = [];
    let searchFrom = 0;
    for (const ch of leftLetters) {
      const re = isParen
        ? new RegExp(`(?:^|\\s)(\\(${ch}\\))\\s+`)
        : new RegExp(`(?:^|\\s)(${ch}\\.)\\s+`);
      const slice = body.slice(searchFrom);
      const m = slice.match(re);
      if (!m) break;
      const fullStart = searchFrom + m.index + (m[0].startsWith(" ") ? 1 : 0);
      leftPositions.push({
        marker: m[1],
        markerStart: fullStart,
        contentStart: searchFrom + m.index + m[0].length,
      });
      searchFrom = searchFrom + m.index + m[0].length;
    }
    if (leftPositions.length < 3) return null;

    if (!hm && leftPositions[0].markerStart > 0) {
      intro = body.slice(0, leftPositions[0].markerStart).trim();
    }

    const rightRe = isParen
      ? /(?:^|\s)(\((?:I|II|III|IV|V|i|ii|iii|iv|v|[1-5])\))\s+/
      : /(?:^|\s)((?:I|II|III|IV|V|i|ii|iii|iv|v|[1-5])\.)\s+/;

    const rows = [];
    for (let i = 0; i < leftPositions.length; i += 1) {
      const start = leftPositions[i].contentStart;
      const end = i + 1 < leftPositions.length ? leftPositions[i + 1].markerStart : body.length;
      const seg = body.slice(start, end).trim();
      const rm = seg.match(rightRe);
      if (!rm) return null;
      const leftVal = seg.slice(0, rm.index).trim();
      const rightVal = seg.slice(rm.index + rm[0].length).trim();
      if (!leftVal || !rightVal) return null;
      rows.push([`${leftPositions[i].marker} ${leftVal}`, `${rm[1]} ${rightVal}`]);
    }
    return rows;
  };

  const rows = tryExtractRows(true) || tryExtractRows(false);
  if (!rows || rows.length < 3) return stem;

  const tableLines = [
    `| ${h1} | ${h2} |`,
    "| --- | --- |",
    ...rows.map(([l, r]) => `| ${l} | ${r} |`),
  ].join("\n");

  return [intro, tableLines, trailing].filter(Boolean).join("\n\n");
};

const MISSING_PDF_FORMULA_RE =
  /\(\s*[A-Za-z]\s*[+\-−]\s*\)|\bdimension\s+of\s+(?:is|are|,)\b|\bvalue\s+of\s+(?:is|are|,)\b|\bhas\s+dimension\s+of\s*,/i;

/* ------------------------------------------------------------------ */
/* 6. Block → candidate                                                */
/* ------------------------------------------------------------------ */

const buildCandidate = (block, idx, answerKeyMap = null) => {
  const warnings = [];
  const { stemAndOptions: rawStemAndOptions, answerRaw: inlineAnswerRaw, solutionText } = extractAnswerAndSolution(
    block.body
  );
  const answerRaw =
    inlineAnswerRaw ||
    (block.number != null && answerKeyMap?.has(block.number)
      ? answerKeyMap.get(block.number)
      : "");
  const { cleanedText: stemAndOptions, pyq } = extractPyqMetadata(rawStemAndOptions);
  const detected = detectOptionRun(stemAndOptions);
  let answer = parseAnswerRaw(answerRaw);
  let stem = collapse(stemAndOptions.replace(/\n+/g, "\n").replace(/\n/g, " "));
  let options = [];

  if (detected) {
    const built = buildOptions(stemAndOptions, detected);
    stem = collapse(built.stem.replace(/\n+/g, " "));
    options = built.options;
  }

  stem = formatPhysicsAndMathLatex(stem);
  stem = formatMatrixListTable(stem);
  options = options.map((o) => ({ ...o, text: formatPhysicsAndMathLatex(o.text) }));

  const marks = detectMarks(stemAndOptions);
  const language = detectLanguage(`${stem} ${options.map((o) => o.text).join(" ")}`);

  if (options.length < 2 && answer.numeric === null && answerRaw) {
    const rawNumMatch = toAsciiDigits(answerRaw).trim().match(/^([-+−]?\d+(?:\.\d+)?)$/);
    if (rawNumMatch) {
      const n = Number(rawNumMatch[1].replace("−", "-"));
      if (Number.isFinite(n)) {
        answer = { ...answer, letters: [], numeric: n };
      }
    }
  }

  let type = detectType({
    stem,
    options,
    letters: answer.letters,
    numeric: answer.numeric,
    marks,
    hasAnswerRaw: Boolean(answerRaw),
  });

  // Assertion-Reason-এ অপশন না পেলে স্ট্যান্ডার্ড ৪টি বসিয়ে দিই
  if (type === "ASSERTION_REASON" && options.length < 2) {
    options = STANDARD_ASSERTION_REASON_OPTIONS.map((text, i) => ({
      key: OPTION_LETTERS[i],
      text,
    }));
    warnings.push("Standard Assertion-Reason options were auto-filled.");
  }

  if (type === "TRUE_FALSE") {
    options = [
      { key: "A", text: "True" },
      { key: "B", text: "False" },
    ];
  }

  // উত্তর ম্যাপিং
  let correctOptions = [];
  let numericValue = null;
  let textAnswer = "";

  if (options.length >= 2) {
    const optionKeys = new Set(options.map((o) => o.key));
    correctOptions = answer.letters.filter((k) => optionKeys.has(k));

    if (type === "TRUE_FALSE" && correctOptions.length === 0 && answer.text) {
      const t = answer.text.toLowerCase();
      if (/^(true|t|সত্য)\b/.test(t)) correctOptions = ["A"];
      else if (/^(false|f|মিথ্যা)\b/.test(t)) correctOptions = ["B"];
    }

    if (!answerRaw) warnings.push("Answer key not found — please mark the correct option.");
    else if (correctOptions.length === 0) warnings.push("Answer key did not match any option.");

    if (type === "SINGLE_CORRECT" && correctOptions.length > 1) {
      type = "MULTIPLE_CORRECT";
    }
    if (options.length < 4 && type === "SINGLE_CORRECT") {
      warnings.push(`Only ${options.length} options detected (expected 4).`);
    }
  } else if (type === "NUMERICAL" || type === "INTEGER") {
    numericValue = answer.numeric;
    if (numericValue === null) warnings.push("Numeric answer not found — enter the value.");
  } else {
    textAnswer = answer.text || "";
    if (type === "SHORT_ANSWER" || type === "LONG_ANSWER") {
      if (!textAnswer && !solutionText) {
        warnings.push("Model answer missing — required before saving.");
      }
    }
  }

  if (stem.length < 12) warnings.push("Question text looks very short — OCR may have missed a part.");
  if (/[�□■]|(?:\b\w\b\s){6,}/.test(stem)) warnings.push("Possible OCR noise detected — double-check the text.");
  if (MISSING_PDF_FORMULA_RE.test(stem)) warnings.push("Possible missing PDF formula/symbol — check original PDF and edit if needed.");

  const needsAttention = [];
  if (stem.length < 12 || /[□■]|(?:\b\w\b\s){6,}/.test(stem)) {
    needsAttention.push("stem");
  }
  if (
    ["SINGLE_CORRECT", "MULTIPLE_CORRECT", "ASSERTION_REASON", "MATRIX_MATCH"].includes(type) &&
    options.length < 4
  ) {
    needsAttention.push("options");
  }
  const hasResolvedAnswer =
    options.length >= 2
      ? correctOptions.length > 0
      : type === "NUMERICAL" || type === "INTEGER"
        ? numericValue !== null
        : Boolean(textAnswer || solutionText);
  if (!hasResolvedAnswer) {
    needsAttention.push("answer");
  }

  const fieldConfidence = {
    stem: Number(
      Math.max(0.2, Math.min(0.98, stem.length < 12 ? 0.35 : /[□■]/.test(stem) ? 0.5 : 0.95)).toFixed(2)
    ),
    options: Number(
      (options.length >= 4 ? 0.95 : options.length >= 2 ? 0.72 : ["NUMERICAL", "INTEGER", "SHORT_ANSWER", "LONG_ANSWER"].includes(type) ? 0.9 : 0.3).toFixed(2)
    ),
    answer: Number((hasResolvedAnswer ? 0.94 : 0.1).toFixed(2)),
    type: Number((options.length >= 2 || numericValue !== null ? 0.92 : 0.75).toFixed(2)),
    solution: Number((solutionText ? 0.9 : 0.5).toFixed(2)),
  };

  const confidence = Math.max(
    0.15,
    Math.min(
      0.98,
      0.9 -
        warnings.length * 0.15 -
        (stem.length < 12 ? 0.2 : 0) +
        (options.length >= 4 ? 0.05 : 0)
    )
  );

  return {
    index: idx + 1,
    number: block.number,
    type,
    language,
    pyq,
    stem,
    options,
    correctOptions,
    numericValue,
    unit: answer.unit || null,
    textAnswer,
    solutionText: solutionText ? collapse(solutionText.replace(/\n+/g, " ")) : "",
    marks,
    confidence: Number(confidence.toFixed(2)),
    fieldConfidence,
    needsAttention,
    warnings,
    needsReview: warnings.length > 0 || needsAttention.length > 0,
  };
};

/* ------------------------------------------------------------------ */
/* 7. Public API                                                       */
/* ------------------------------------------------------------------ */

const ANSWER_KEY_HEADER_RE =
  /^[ \t]*(?:answer\s*key|answers?|উত্তরমালা|উত্তর\s*পত্র)[ \t]*:?[ \t]*$/i;
const ANSWER_KEY_ENTRY_RE =
  /^[ \t]*(?:Q(?:uestion)?\.?[ \t]*)?([0-9০-৯]{1,3})[ \t]*[\.):\-–]?[ \t]+(\(?[A-Fa-f1-6ক-চ](?:[ \t]*[,;&\/][ \t]*[A-Fa-f1-6ক-চ])*\)?|[-+−]?\d+(?:\.\d+)?|True|False)[ \t]*$/i;

const extractTrailingAnswerKey = (cleanedText = "") => {
  const lines = cleanedText.split("\n");
  const answerKeyMap = new Map();

  let headerIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (ANSWER_KEY_HEADER_RE.test(lines[i])) {
      headerIdx = i;
    }
  }

  let cutIdx = -1;
  if (headerIdx >= 0) {
    const tailEntries = [];
    for (let i = headerIdx + 1; i < lines.length; i += 1) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      const m = trimmed.match(ANSWER_KEY_ENTRY_RE);
      if (m) {
        tailEntries.push({ num: Number(toAsciiDigits(m[1])), ans: m[2].trim() });
      }
    }
    if (tailEntries.length >= 2) {
      for (const e of tailEntries) answerKeyMap.set(e.num, e.ans);
      cutIdx = headerIdx;
    }
  }

  if (cutIdx < 0) {
    // Also detect a trailing contiguous Answer Key block without header (>= 5 short entries)
    let firstEntryIdx = lines.length;
    const trailing = [];
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      const m = trimmed.match(ANSWER_KEY_ENTRY_RE);
      if (m) {
        trailing.push({ num: Number(toAsciiDigits(m[1])), ans: m[2].trim() });
        firstEntryIdx = i;
      } else {
        break;
      }
    }
    if (trailing.length >= 5) {
      for (const e of trailing) answerKeyMap.set(e.num, e.ans);
      cutIdx = firstEntryIdx;
    }
  }

  if (cutIdx < 0) {
    return { questionText: cleanedText, answerKeyMap };
  }
  return {
    questionText: lines.slice(0, cutIdx).join("\n").trim(),
    answerKeyMap,
  };
};

export const parseCandidateQuestionsFromText = (rawText = "", { maxQuestions = 200 } = {}) => {
  const cleaned = cleanRawText(rawText);
  if (!cleaned) return [];

  const { questionText, answerKeyMap } = extractTrailingAnswerKey(cleaned);
  const blocks = splitIntoQuestionBlocks(questionText || cleaned).slice(0, maxQuestions);
  return blocks
    .map((block, idx) => buildCandidate(block, idx, answerKeyMap))
    .filter((c) => c.stem.length > 0 || c.options.length > 0);
};

/**
 * একটি মাত্র প্রশ্ন পেস্ট করলে (Smart Paste) তার জন্য সুবিধাজনক র‍্যাপার।
 * প্রথম candidate রিটার্ন করে; নম্বর না থাকলে পুরো টেক্সটকেই এক প্রশ্ন ধরে।
 */
export const parseSingleQuestionText = (rawText = "") => {
  const cleaned = cleanRawText(rawText);
  if (!cleaned) return null;

  const blocks = splitIntoQuestionBlocks(cleaned);
  const body = blocks.length === 1 ? blocks[0] : { number: null, body: cleaned };
  return buildCandidate(body, 0);
};
