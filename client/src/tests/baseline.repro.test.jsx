import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import MathText from "../components/common/MathText.jsx";

describe("Phase 0 — Client Baseline & Security Checks", () => {
  it("MathText escapes raw HTML/XSS payloads safely", () => {
    const payload = '<img src=x onerror="window.__xss=1"> $x^2 + 1$';
    const { container } = render(<MathText text={payload} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
    expect(container.innerHTML).toContain("&lt;img");
    expect(container.querySelector(".katex")).not.toBeNull();
  });

  it.fails("A11 [P1]: CodeImportTab must not inject raw SVG via dangerouslySetInnerHTML", () => {
    const filePath = path.resolve(process.cwd(), "src/pages/Admin/CodeImportTab.jsx");
    const source = fs.readFileSync(filePath, "utf8");
    expect(source).not.toContain("dangerouslySetInnerHTML={{ __html: it.questionMedia.svg }}");
  });
});
