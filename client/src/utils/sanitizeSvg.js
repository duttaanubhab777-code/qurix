/**
 * Sanitize untrusted SVG strings and convert them to safe data URLs for <img> rendering.
 * Never render raw SVG strings via dangerouslySetInnerHTML.
 */

const DANGEROUS_TAGS = [
  "script",
  "foreignobject",
  "iframe",
  "object",
  "embed",
  "applet",
  "meta",
  "link",
  "base",
  "style",
];

const DANGEROUS_TAG_BLOCK_RE = new RegExp(
  `<\\s*(${DANGEROUS_TAGS.join("|")})\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*\\1\\s*>`,
  "gi"
);

const DANGEROUS_SELF_CLOSING_RE = new RegExp(
  `<\\s*(${DANGEROUS_TAGS.join("|")})\\b[^>]*\\/?>`,
  "gi"
);

const EVENT_HANDLER_ATTR_RE = /\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const DANGEROUS_URI_ATTR_RE =
  /\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*'|(?:javascript|vbscript):[^\s>]+)/gi;

const CSS_EXPRESSION_RE = /expression\s*\([^)]*\)|url\s*\(\s*['"]?\s*javascript:[^)]*\)/gi;

export function sanitizeSvgMarkup(rawSvg) {
  if (typeof rawSvg !== "string") return "";
  let svg = rawSvg.trim();
  if (!svg) return "";

  // Extract first <svg ...>...</svg> block if surrounded by noise
  const match = svg.match(/<svg\b[\s\S]*<\/svg>/i);
  if (!match) return "";
  svg = match[0];

  // Strip dangerous elements (both paired and self-closing)
  svg = svg.replace(DANGEROUS_TAG_BLOCK_RE, "");
  svg = svg.replace(DANGEROUS_SELF_CLOSING_RE, "");

  // Strip inline event handlers (onload, onclick, onerror, etc.)
  svg = svg.replace(EVENT_HANDLER_ATTR_RE, "");

  // Strip javascript:/vbscript:/data:text/html hrefs
  svg = svg.replace(DANGEROUS_URI_ATTR_RE, "");

  // Strip dangerous CSS expressions inside style attributes
  svg = svg.replace(CSS_EXPRESSION_RE, "");

  // Ensure xmlns attribute exists so <img> renders the SVG data URL cleanly
  if (!/\bxmlns\s*=/i.test(svg)) {
    svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return svg;
}

export function svgToSafeDataUrl(rawSvg) {
  const clean = sanitizeSvgMarkup(rawSvg);
  if (!clean) return "";
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}
