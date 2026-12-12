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
    .replace(/`([^`\n]+?)`/g, '<code class="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.92em] text-slate-800">$1</code>')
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

const renderSegment = (rawText = "") => {
  if (!rawText) return "";

  // Auto-convert natural math (a/b, x^2, x², H₂O, sqrt(x), π, <=, etc.) into $...$
  const text = convertNaturalMathToLatex(rawText);

  // Render $$...$$, \[...\], $...$, \(...\)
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

export default function MathText({ text = "", className = "" }) {
  const renderedHtml = useMemo(() => renderSegment(text), [text]);

  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}
