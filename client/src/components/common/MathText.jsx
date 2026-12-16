import { useMemo } from "react";
import katex from "katex";
import { convertNaturalMathToLatex } from "../../utils/mathAutoConvert.js";

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const formatInlineMarkdown = (str = "") =>
  escapeHtml(str)
    .replace(
      /\*\*([\s\S]+?)\*\*/g,
      (match, inner) => {
        // Avoid accidental cross-paragraph bolding on stray **
        if (inner.includes("\n\n")) return match;
        return `<strong class="font-extrabold text-fg">${inner}</strong>`;
      }
    )
    .replace(
      /`([^`\n]+?)`/g,
      '<code class="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[0.9em] font-bold text-fg">$1</code>'
    )
    .replace(/\n/g, "<br />");

const katexRender = (formula, displayMode = false, fallback = "") => {
  try {
    return katex.renderToString(formula.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return escapeHtml(fallback || formula);
  }
};

const BARE_LATEX_RE =
  /(\\(?:frac|sqrt|sum|int|lim|alpha|beta|gamma|delta|theta|lambda|mu|pi|omega|pm|times|cdot|leq|geq|neq|approx|infty)(?:\{[^{}]*\})*)/g;

const MATH_TOKEN_RE =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$(?!\$)[\s\S]+?\$|\\\([\s\S]+?\\\))/g;

/**
 * Renders inline math + Markdown (**bold**, `code`, line breaks) cleanly.
 * Math expressions are tokenized into private-use placeholders BEFORE Markdown parsing
 * so bold spans like **স্টেপ 1 ($x > 0$):** or **Answer: $x = 2$** always render bold!
 */
const renderInlineMath = (rawText = "") => {
  if (!rawText) return "";

  const text = convertNaturalMathToLatex(rawText);
  const mathTokens = [];
  const stashMath = (html) => {
    const idx = mathTokens.length;
    mathTokens.push(html);
    return `\uE000QURIXMATH${idx}\uE001`;
  };

  // 1. Extract delimited LaTeX blocks ($...$, $$...$$, \(...\), \[...\])
  let tokenized = text.replace(MATH_TOKEN_RE, (token) => {
    let displayMode = false;
    let formula = token;

    if (token.startsWith("$$") && token.endsWith("$$")) {
      displayMode = true;
      formula = token.slice(2, -2);
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      displayMode = true;
      formula = token.slice(2, -2);
    } else if (token.startsWith("$") && token.endsWith("$")) {
      formula = token.slice(1, -1);
    } else if (token.startsWith("\\(") && token.endsWith("\\)")) {
      formula = token.slice(2, -2);
    }

    return stashMath(katexRender(formula, displayMode, token));
  });

  // 2. Extract any remaining bare LaTeX commands (\frac{1}{2}, \sqrt{x}, etc.)
  tokenized = tokenized.replace(BARE_LATEX_RE, (m) =>
    stashMath(katexRender(m, false, m))
  );

  // 3. Escape HTML and apply Markdown (**bold**, `code`, newlines) across full text
  const formatted = formatInlineMarkdown(tokenized);

  // 4. Restore KaTeX HTML tokens
  return formatted.replace(
    /\uE000QURIXMATH(\d+)\uE001/g,
    (_, idx) => mathTokens[Number(idx)] ?? ""
  );
};

/**
 * Splits a Markdown table row on `|` while ignoring `|` inside $...$, $$...$$, or escaped \|.
 * Ensures modulus expressions like $|x - 1|$ inside table cells never split columns!
 */
const splitTableCells = (line = "") => {
  const trimmed = line.trim();
  const inner = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const clean = inner.endsWith("|") && !inner.endsWith("\\|") ? inner.slice(0, -1) : inner;

  const cells = [];
  let buf = "";
  let inDollar = false;
  let inDoubleDollar = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (ch === "\\" && next === "|") {
      buf += "|";
      i += 1;
      continue;
    }
    if (ch === "$" && next === "$") {
      inDoubleDollar = !inDoubleDollar;
      buf += "$$";
      i += 1;
      continue;
    }
    if (ch === "$" && !inDoubleDollar) {
      inDollar = !inDollar;
      buf += "$";
      continue;
    }
    if (ch === "|" && !inDollar && !inDoubleDollar) {
      cells.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  cells.push(buf.trim());
  return cells;
};

const isTableSeparatorRow = (line = "") => {
  const t = line.trim();
  if (!t.includes("|") || !t.includes("-")) return false;
  const cells = splitTableCells(t);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
};

const isTableLine = (line = "") => {
  const t = line.trim();
  return t.startsWith("|") && t.endsWith("|") && t.length >= 3;
};

const renderTableBlock = (headerLine, bodyLines) => {
  const headers = splitTableCells(headerLine);
  const rows = bodyLines.map((l) => splitTableCells(l));

  const thHtml = headers
    .map(
      (h) =>
        `<th class="px-3 py-2.5 text-left text-xs font-extrabold uppercase tracking-wide text-white border-r border-white/15 last:border-r-0">${renderInlineMath(h)}</th>`
    )
    .join("");

  const tbodyHtml = rows
    .map((cells, rIdx) => {
      const bg = rIdx % 2 === 0 ? "bg-surface" : "bg-surface-2/70";
      const tds = headers
        .map((_, cIdx) => {
          const val = cells[cIdx] ?? "";
          return `<td class="px-3 py-2.5 align-middle text-sm font-semibold text-fg border-r border-line last:border-r-0">${renderInlineMath(val)}</td>`;
        })
        .join("");
      return `<tr class="${bg} border-t border-line">${tds}</tr>`;
    })
    .join("");

  return `<div class="my-2.5 w-full overflow-x-auto rounded-2xl border border-line bg-surface shadow-2xs"><table class="qx-math-table w-full border-collapse text-left"><thead><tr style="background:var(--grad-header)">${thHtml}</tr></thead><tbody>${tbodyHtml}</tbody></table></div>`;
};

const renderSegment = (rawText = "") => {
  if (!rawText) return "";
  const normalized = String(rawText).replace(/\r\n/g, "\n");

  // Fast path if no pipe table separator exists
  if (!normalized.includes("|")) {
    return renderInlineMath(normalized);
  }

  const lines = normalized.split("\n");
  const blocks = [];
  let textBuf = [];
  let i = 0;

  const flushText = () => {
    if (textBuf.length > 0) {
      blocks.push(renderInlineMath(textBuf.join("\n")));
      textBuf = [];
    }
  };

  while (i < lines.length) {
    if (
      i + 1 < lines.length &&
      isTableLine(lines[i]) &&
      isTableSeparatorRow(lines[i + 1])
    ) {
      flushText();
      const headerLine = lines[i];
      i += 2;
      const bodyLines = [];
      while (i < lines.length && isTableLine(lines[i])) {
        bodyLines.push(lines[i]);
        i += 1;
      }
      blocks.push(renderTableBlock(headerLine, bodyLines));
    } else {
      textBuf.push(lines[i]);
      i += 1;
    }
  }
  flushText();

  return blocks.join("");
};

export default function MathText({ text = "", className = "" }) {
  const renderedHtml = useMemo(() => renderSegment(text), [text]);

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}
