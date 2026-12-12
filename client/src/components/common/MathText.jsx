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
    .replace(/\*\*([^*\n]+?)\*\*/g, '<strong class="font-bold text-slate-900">$1</strong>')
    .replace(
      /`([^`\n]+?)`/g,
      '<code class="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em] text-slate-800">$1</code>'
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

const renderPlainWithBareLatex = (plain = "") => {
  if (!plain) return "";
  const autoMathRe =
    /(\\(?:frac|sqrt|sum|int|lim|alpha|beta|gamma|delta|theta|lambda|mu|pi|omega|pm|times|cdot|leq|geq|neq|approx|infty)(?:\{[^{}]*\})*)/g;

  let last = 0;
  let out = "";
  let m;

  while ((m = autoMathRe.exec(plain)) !== null) {
    if (m.index > last) {
      out += formatInlineMarkdown(plain.slice(last, m.index));
    }
    out += katexRender(m[0], false, m[0]);
    last = autoMathRe.lastIndex;
  }

  if (last < plain.length) {
    out += formatInlineMarkdown(plain.slice(last));
  }
  return out;
};

const renderInlineMath = (rawText = "") => {
  if (!rawText) return "";

  const text = convertNaturalMathToLatex(rawText);
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$(?!\$)[\s\S]+?\$|\\\([\s\S]+?\\\))/g;
  let lastIndex = 0;
  let html = "";
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      html += renderPlainWithBareLatex(text.slice(lastIndex, match.index));
    }

    const token = match[0];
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

    html += katexRender(formula, displayMode, token);
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    html += renderPlainWithBareLatex(text.slice(lastIndex));
  }

  return html;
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
      const bg = rIdx % 2 === 0 ? "bg-white" : "bg-slate-50/80";
      const tds = headers
        .map((_, cIdx) => {
          const val = cells[cIdx] ?? "";
          return `<td class="px-3 py-2.5 align-middle text-sm text-slate-800 border-r border-slate-200/80 last:border-r-0">${renderInlineMath(val)}</td>`;
        })
        .join("");
      return `<tr class="${bg} border-t border-slate-200/80">${tds}</tr>`;
    })
    .join("");

  return `<div class="my-2.5 w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs"><table class="w-full border-collapse text-left"><thead><tr class="bg-[#0B1A4A]">${thHtml}</tr></thead><tbody>${tbodyHtml}</tbody></table></div>`;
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
