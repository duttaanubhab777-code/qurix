import { useMemo } from "react";
import katex from "katex";

const escapeHtml = (str = "") =>
  String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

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

/**
 * Plain text অংশে $...$ ছাড়া লেখা সাধারণ LaTeX/Math টোকেন (যেমন E_1, E_n, 1^2, n^2, \frac{1}{2}, \sqrt{x}) অটো-রেন্ডার করে।
 */
const renderPlainWithAutoMath = (plain = "") => {
  if (!plain) return "";
  const autoMathRe =
    /(\\(?:frac|sqrt|sum|int|lim|alpha|beta|gamma|delta|theta|lambda|mu|pi|omega|pm|times|cdot|leq|geq|neq|approx|infty)(?:\{[^{}]*\})*|\b[A-Za-z0-9]+(?:_(?:\{[^{}]+\}|[A-Za-z0-9]+)|\^(?:\{[^{}]+\}|[A-Za-z0-9+-]+))+\b)/g;

  let last = 0;
  let out = "";
  let m;

  while ((m = autoMathRe.exec(plain)) !== null) {
    if (m.index > last) {
      out += escapeHtml(plain.slice(last, m.index)).replace(/\n/g, "<br />");
    }
    out += katexRender(m[0], false, m[0]);
    last = autoMathRe.lastIndex;
  }

  if (last < plain.length) {
    out += escapeHtml(plain.slice(last)).replace(/\n/g, "<br />");
  }
  return out;
};

const renderSegment = (text = "") => {
  if (!text) return "";

  // Supports $$...$$, \[...\], $...$, \(...\) + bare LaTeX auto-detection
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\$(?!\$)[\s\S]+?\$|\\\([\s\S]+?\\\))/g;
  let lastIndex = 0;
  let html = "";
  let match;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      html += renderPlainWithAutoMath(text.slice(lastIndex, match.index));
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
    html += renderPlainWithAutoMath(text.slice(lastIndex));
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
