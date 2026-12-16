const SUPERSCRIPT_MAP = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁺": "+",
  "⁻": "-",
  "⁼": "=",
  "⁽": "(",
  "⁾": ")",
  "ⁿ": "n",
  "ⁱ": "i",
};

const SUBSCRIPT_MAP = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₊": "+",
  "₋": "-",
  "₌": "=",
  "₍": "(",
  "₎": ")",
  "ₐ": "a",
  "ₑ": "e",
  "ᵢ": "i",
  "ₙ": "n",
  "ₓ": "x",
};

const UNICODE_SYMBOLS = [
  ["π", "\\pi"],
  ["θ", "\\theta"],
  ["α", "\\alpha"],
  ["β", "\\beta"],
  ["γ", "\\gamma"],
  ["δ", "\\delta"],
  ["Δ", "\\Delta"],
  ["λ", "\\lambda"],
  ["μ", "\\mu"],
  ["ω", "\\omega"],
  ["Ω", "\\Omega"],
  ["σ", "\\sigma"],
  ["Σ", "\\Sigma"],
  ["φ", "\\phi"],
  ["∞", "\\infty"],
  ["±", "\\pm"],
  ["≤", "\\le"],
  ["≥", "\\ge"],
  ["≠", "\\ne"],
  ["≈", "\\approx"],
  ["×", "\\times"],
  ["÷", "\\div"],
  ["→", "\\to"],
  ["⇒", "\\Rightarrow"],
  ["∫", "\\int"],
  ["°", "^{\\circ}"],
];

const PROSE_SLASH_WORDS = new Set([
  "and/or",
  "en/bn",
  "yes/no",
  "true/false",
  "pass/fail",
  "on/off",
  "am/pm",
  "km/h",
  "m/s",
  "rs/kg",
  "he/she",
  "his/her",
  "input/output",
  "pdf/image",
]);

const decodeMap = (str, map) =>
  str
    .split("")
    .map((ch) => map[ch] ?? ch)
    .join("");

/**
 * Converts a plain-text chunk (outside existing $...$ / $$...$$ blocks)
 * so natural math like a/b, (x+1)/(x-1), x^2, x², H₂O, sqrt(x+1), √x, <=, >=, ±, π
 * becomes clean $...$ LaTeX without forcing users to type raw LaTeX.
 */
const convertPlainSegment = (plain = "") => {
  if (!plain) return "";
  let s = plain;

  // 0. PDF-flattened physics dimensional formulas (e.g. "M L -1 T -2", "M -1 L 3 T -2") & spaced SI exponents
  s = s.replace(
    /\b(M(?:\s*[-−+]?\s*\d+)?)\s+(L(?:\s*[-−+]?\s*\d+)?)\s+(T(?:\s*[-−+]?\s*\d+)?)(?:\s+([AIK](?:\s*[-−+]?\s*\d+)?))?\b/g,
    (full, mPart, lPart, tPart, extraPart) => {
      const parts = [mPart, lPart, tPart, extraPart].filter(Boolean);
      const hasExponent = parts.some((pt) => /[-−+]?\d+/.test(pt));
      if (!hasExponent) return full;
      const fmt = (pt) => {
        const mm = pt.match(/^([MLTAIK])\s*([-−+]?\s*\d+)?$/);
        if (!mm) return pt;
        if (!mm[2]) return mm[1];
        const exp = mm[2].replace(/\s+/g, "").replace("−", "-");
        return `${mm[1]}^{${exp}}`;
      };
      return `$${parts.map(fmt).join(" ")}$`;
    }
  );
  s = s.replace(/\bN\s*s\s*m\s*[-−]\s*(\d+)\b/g, "$N\\,s\\,m^{-$1}$");
  s = s.replace(/\bN\s*sm\s*[-−]\s*(\d+)\b/g, "$N\\,s\\,m^{-$1}$");
  s = s.replace(/\bkg\s*m\s*[-−]\s*(\d+)\b/g, "$kg\\,m^{-$1}$");
  s = s.replace(/\bm\s*s\s*[-−]\s*(\d+)\b/g, "$m\\,s^{-$1}$");

  // 1. Unicode superscripts & subscripts attached to a base token: x², 10⁻³, H₂O
  s = s.replace(
    /([A-Za-z0-9]+|[)\]])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+)/g,
    (_, base, sup) => `$${base}^{${decodeMap(sup, SUPERSCRIPT_MAP)}}$`
  );
  s = s.replace(
    /([A-Za-z0-9]+|[)\]])([₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑᵢₙₓ]+)/g,
    (_, base, sub) => `$${base}_{${decodeMap(sub, SUBSCRIPT_MAP)}}$`
  );

  // 2. Roots: sqrt(...), cbrt(...), √(...), √x
  s = s.replace(/\bcbrt\(([^()]+)\)/gi, (_, inner) => `$\\sqrt[3]{${inner.trim()}}$`);
  s = s.replace(/\bsqrt\(([^()]+)\)/gi, (_, inner) => `$\\sqrt{${inner.trim()}}$`);
  s = s.replace(/√\(([^()]+)\)/g, (_, inner) => `$\\sqrt{${inner.trim()}}$`);
  s = s.replace(/√([A-Za-z0-9]+)/g, (_, inner) => `$\\sqrt{${inner}}$`);

  // 3. Fractions: (a+b)/(c+d), a/b, 1/2, dy/dx, x^2/y^2 (skip URLs & prose slash pairs)
  s = s.replace(
    /(?<![A-Za-z0-9:/$.])(\([^()]+\)|[A-Za-z0-9πθαβγΔλωΩμσφ]+(?:\^[A-Za-z0-9{}()-]+)?)\s*\/\s*(\([^()]+\)|[A-Za-z0-9πθαβγΔλωΩμσφ]+(?:\^[A-Za-z0-9{}()-]+)?)(?![A-Za-z0-9:/])/g,
    (full, num, den) => {
      const lower = full.replace(/\s+/g, "").toLowerCase();
      if (PROSE_SLASH_WORDS.has(lower)) return full;
      // Avoid plain English multi-letter word/word pairs like "student/teacher"
      const isPlainWord = (t) => /^[A-Za-z]{3,}$/.test(t);
      if (isPlainWord(num) && isPlainWord(den) && num !== "sin" && num !== "cos") {
        return full;
      }
      const cleanNum = num.startsWith("(") && num.endsWith(")") ? num.slice(1, -1) : num;
      const cleanDen = den.startsWith("(") && den.endsWith(")") ? den.slice(1, -1) : den;
      const subGreek = (v) =>
        UNICODE_SYMBOLS.reduce((acc, [sym, ltx]) => (acc.includes(sym) ? acc.split(sym).join(ltx + " ") : acc), v).trim();
      return `$\\frac{${subGreek(cleanNum)}}{${subGreek(cleanDen)}}$`;
    }
  );

  // 4. Caret powers & underscore subscripts outside $...$: x^(n+1), x^2, e^-x, E_1, a_n
  // Split again on newly created $...$ so we don't nest $ inside $
  const parts = s.split(/(\$[^$]+\$)/g);
  s = parts
    .map((part) => {
      if (part.startsWith("$") && part.endsWith("$")) return part;
      let p = part;
      p = p.replace(
        /\b([A-Za-z0-9]+)\^\(([^()]+)\)/g,
        (_, base, exp) => `$${base}^{${exp}}$`
      );
      p = p.replace(
        /\b([A-Za-z0-9]+)\^([+-]?[A-Za-z0-9]+)\b/g,
        (_, base, exp) => `$${base}^{${exp}}$`
      );
      p = p.replace(
        /\b([A-Za-z]+)_\(([^()]+)\)/g,
        (_, base, sub) => `$${base}_{${sub}}$`
      );
      p = p.replace(
        /\b([A-Za-z]{1,2})_([A-Za-z0-9]+)\b/g,
        (_, base, sub) => `$${base}_{${sub}}$`
      );

      // 5. ASCII math operators when surrounded by spaces or digits
      p = p.replace(/(^|\s)<=(?=\s|$)/g, "$1$\\le$");
      p = p.replace(/(^|\s)>=(?=\s|$)/g, "$1$\\ge$");
      p = p.replace(/(^|\s)!=(?=\s|$)/g, "$1$\\ne$");
      p = p.replace(/(^|\s)\+-(?=\s|\d)/g, "$1$\\pm$");
      p = p.replace(/(^|\s)=>(?=\s|$)/g, "$1$\\Rightarrow$");
      p = p.replace(/(^|\s)->(?=\s|$)/g, "$1$\\to$");

      // 6. Standalone Unicode math symbols
      for (const [sym, latex] of UNICODE_SYMBOLS) {
        if (p.includes(sym)) {
          p = p.split(sym).join(`$${latex}$`);
        }
      }
      return p;
    })
    .join("");

  // Merge adjacent $...$$...$ cleanly if touching
  s = s.replace(/\$\$/g, " ");
  return s;
};

/**
 * Converts natural math expressions in a full string to LaTeX while preserving
 * any existing $...$, $$...$$, \(...\), or \[...\] blocks verbatim.
 */
export const convertNaturalMathToLatex = (input = "") => {
  if (!input || typeof input !== "string") return "";

  const existingMathRe =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$(?!\$)[\s\S]+?\$|\\\([\s\S]+?\\\))/g;
  let last = 0;
  let result = "";
  let match;

  while ((match = existingMathRe.exec(input)) !== null) {
    if (match.index > last) {
      result += convertPlainSegment(input.slice(last, match.index));
    }
    result += match[0];
    last = existingMathRe.lastIndex;
  }

  if (last < input.length) {
    result += convertPlainSegment(input.slice(last));
  }

  return result;
};
