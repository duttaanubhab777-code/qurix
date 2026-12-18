import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const parseHex = (hex) => {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

const relativeLuminance = ([r, g, b]) => {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
};

const contrastRatio = (hex1, hex2) => {
  const l1 = relativeLuminance(parseHex(hex1));
  const l2 = relativeLuminance(parseHex(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

const extractTokens = (cssBlock) => {
  const tokens = {};
  const re = /--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/g;
  let m;
  while ((m = re.exec(cssBlock)) !== null) {
    tokens[m[1]] = m[2];
  }
  return tokens;
};

describe("Phase 7 — WCAG 2.1 AA Contrast & Accessibility Audit", () => {
  const cssPath = path.resolve(process.cwd(), "src/styles/index.css");
  const css = fs.readFileSync(cssPath, "utf8");

  const lightMatch = css.match(/:root,\s*:root\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
  const darkMatch = css.match(/:root\[data-theme="dark"\]\s*\{([\s\S]*?)\}/);

  const light = extractTokens(lightMatch?.[1] || "");
  const dark = extractTokens(darkMatch?.[1] || "");

  const PAIRS = [
    ["fg", "bg"],
    ["fg", "surface"],
    ["fg-muted", "surface"],
    ["fg-subtle", "surface"],
    ["primary-fg", "primary"],
    ["primary", "surface"],
    ["success", "surface"],
    ["warning", "surface"],
    ["danger", "surface"],
    ["info", "surface"],
  ];

  it("Light theme tokens meet WCAG 2.1 AA (>= 4.5:1) across all core & semantic pairs", () => {
    for (const [fgKey, bgKey] of PAIRS) {
      const ratio = contrastRatio(light[fgKey], light[bgKey]);
      expect(
        ratio,
        `Light theme ${fgKey} (${light[fgKey]}) on ${bgKey} (${light[bgKey]}) = ${ratio.toFixed(2)}:1`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("Dark theme tokens meet WCAG 2.1 AA (>= 4.5:1) across all core & semantic pairs", () => {
    for (const [fgKey, bgKey] of PAIRS) {
      const ratio = contrastRatio(dark[fgKey], dark[bgKey]);
      expect(
        ratio,
        `Dark theme ${fgKey} (${dark[fgKey]}) on ${bgKey} (${dark[bgKey]}) = ${ratio.toFixed(2)}:1`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("AppLayout exposes skip-to-content link and #main-content landmark", () => {
    const layoutSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/layout/AppLayout.jsx"),
      "utf8"
    );
    expect(layoutSrc).toContain('href="#main-content"');
    expect(layoutSrc).toContain('id="main-content"');
  });

  it("Persona accent tokens (board, engineering, medical, fun) meet WCAG 2.1 AA (>= 4.5:1) in light and dark themes", () => {
    const personas = ["board", "engineering", "medical", "fun"];
    for (const key of personas) {
      const lightRe = new RegExp(`:root\\[data-persona="${key}"\\]\\s*\\{([\\s\\S]*?)\\}`);
      const darkRe = new RegExp(`:root\\[data-theme="dark"\\]\\[data-persona="${key}"\\]\\s*\\{([\\s\\S]*?)\\}`);
      const lTok = extractTokens(css.match(lightRe)?.[1] || "");
      const dTok = extractTokens(css.match(darkRe)?.[1] || "");
      if (lTok["persona-accent"]) {
        const r1 = contrastRatio(lTok["persona-accent"], light.surface);
        expect(r1, `Light persona ${key} accent on surface = ${r1.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
      if (dTok["persona-accent"]) {
        const r2 = contrastRatio(dTok["persona-accent"], dark.surface);
        expect(r2, `Dark persona ${key} accent on surface = ${r2.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
