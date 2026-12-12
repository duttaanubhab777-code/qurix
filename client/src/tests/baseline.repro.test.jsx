import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import MathText from "../components/common/MathText.jsx";
import { sanitizeSvgMarkup, svgToSafeDataUrl } from "../utils/sanitizeSvg.js";

describe("Phase 1 — Client Security & Sanitization Checks", () => {
  it("MathText escapes raw HTML/XSS payloads safely", () => {
    const payload = '<img src=x onerror="window.__xss=1"> $x^2 + 1$';
    const { container } = render(<MathText text={payload} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
    expect(container.innerHTML).toContain("&lt;img");
    expect(container.querySelector(".katex")).not.toBeNull();
  });

  it("A11 [P1]: CodeImportTab must not inject raw SVG via dangerouslySetInnerHTML", () => {
    const filePath = path.resolve(process.cwd(), "src/pages/Admin/CodeImportTab.jsx");
    const source = fs.readFileSync(filePath, "utf8");
    expect(source).not.toContain("dangerouslySetInnerHTML={{ __html: it.questionMedia.svg }}");
    expect(source).toContain("svgToSafeDataUrl");
  });

  it("A11 [P1]: sanitizeSvgMarkup strips script, foreignObject, event handlers, and javascript: URIs", () => {
    const malicious =
      '<svg onload="alert(1)"><script>alert(2)</script><foreignObject><div>xss</div></foreignObject><a xlink:href="javascript:alert(3)"><circle cx="10" cy="10" r="5" onclick="evil()"/></a></svg>';
    const clean = sanitizeSvgMarkup(malicious);
    expect(clean).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(clean).toContain("<circle");
    expect(clean.toLowerCase()).not.toContain("<script");
    expect(clean.toLowerCase()).not.toContain("<foreignobject");
    expect(clean.toLowerCase()).not.toContain("onload");
    expect(clean.toLowerCase()).not.toContain("onclick");
    expect(clean.toLowerCase()).not.toContain("javascript:");

    const dataUrl = svgToSafeDataUrl(malicious);
    expect(dataUrl.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(dataUrl).toLowerCase()).not.toContain("onload");
  });

  it("A12 [P1]: LoginPage whitelists otp_error codes instead of echoing arbitrary query strings", () => {
    const filePath = path.resolve(process.cwd(), "src/pages/Login/LoginPage.jsx");
    const source = fs.readFileSync(filePath, "utf8");
    expect(source).toContain("OTP_ERROR_MESSAGES");
    expect(source).not.toContain('useState(otpError || "")');
  });

  it("E6 [P1]: ForgotPasswordPage handles anti-enumeration null verifyUrl without throwing", () => {
    const filePath = path.resolve(process.cwd(), "src/pages/ForgotPassword/ForgotPasswordPage.jsx");
    const source = fs.readFileSync(filePath, "utf8");
    expect(source).not.toContain('throw new Error("Could not generate Hosted OTP reset link.")');
    expect(source).toContain("setNotice");
  });
});
