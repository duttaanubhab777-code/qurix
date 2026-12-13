import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import {
  ThemeProvider,
  useTheme,
  THEME_STORAGE_KEY,
} from "../context/ThemeContext.jsx";
import { ToastProvider, useToast } from "../context/ToastContext.jsx";
import {
  computeMotionMode,
  detectLowEndDevice,
  useMotionMode,
} from "../hooks/useMotion.js";
import Modal from "../components/ui/Modal.jsx";
import Sheet from "../components/ui/Sheet.jsx";
import ErrorBoundary from "../components/ui/ErrorBoundary.jsx";
import {
  getScrollLockCount,
  resetScrollLockForTests,
} from "../components/ui/scrollLock.js";

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
  }),
}));

vi.mock("../services/user.api.js", () => ({
  userApi: {
    updateProfile: vi.fn().mockResolvedValue({ success: true }),
  },
}));

// Helper: WCAG 2.1 relative luminance & contrast ratio
const hexToRgb = (hex) => {
  const clean = hex.replace("#", "").trim();
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const luminance = ([r, g, b]) => {
  const ch = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};

const contrastRatio = (hexA, hexB) => {
  const l1 = luminance(hexToRgb(hexA));
  const l2 = luminance(hexToRgb(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

const extractCssTokens = (cssText, blockSelectorRegex) => {
  const match = cssText.match(blockSelectorRegex);
  if (!match) return {};
  const tokens = {};
  for (const m of match[1].matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[m[1]] = m[2];
  }
  return tokens;
};

describe("Phase 3 — Design System, Theming, Motion & Overlays (§6.1–6.4, §8.2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset.theme = "light";
    document.documentElement.dataset.motion = "full";
    resetScrollLockForTests();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    resetScrollLockForTests();
  });

  it("WCAG AA contrast: all light and dark token pairs meet >= 4.5:1", () => {
    const cssPath = path.resolve(process.cwd(), "src/styles/index.css");
    const css = fs.readFileSync(cssPath, "utf8");

    const light = extractCssTokens(css, /:root,\s*:root\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
    const dark = extractCssTokens(css, /:root\[data-theme="dark"\]\s*\{([\s\S]*?)\}/);

    const pairs = [
      ["--fg", "--bg"],
      ["--fg", "--surface"],
      ["--fg", "--surface-2"],
      ["--fg-muted", "--bg"],
      ["--fg-muted", "--surface"],
      ["--fg-muted", "--surface-2"],
      ["--fg-subtle", "--surface"],
      ["--fg-subtle", "--surface-2"],
      ["--brand", "--surface"],
      ["--primary", "--surface"],
      ["--primary-fg", "--primary"],
      ["--success", "--surface"],
      ["--warning", "--surface"],
      ["--danger", "--surface"],
      ["--info", "--surface"],
    ];

    for (const [fg, bg] of pairs) {
      expect(light[fg], `light ${fg} missing`).toBeTruthy();
      expect(light[bg], `light ${bg} missing`).toBeTruthy();
      expect(
        contrastRatio(light[fg], light[bg]),
        `Light contrast ${fg} (${light[fg]}) on ${bg} (${light[bg]})`
      ).toBeGreaterThanOrEqual(4.5);

      expect(dark[fg], `dark ${fg} missing`).toBeTruthy();
      expect(dark[bg], `dark ${bg} missing`).toBeTruthy();
      expect(
        contrastRatio(dark[fg], dark[bg]),
        `Dark contrast ${fg} (${dark[fg]}) on ${bg} (${dark[bg]})`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("Flash-free boot script in index.html sets data-theme and theme-color before paint", () => {
    const htmlPath = path.resolve(process.cwd(), "index.html");
    const html = fs.readFileSync(htmlPath, "utf8");
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    expect(scriptMatch).toBeTruthy();

    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }

    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    // Execute inline boot script
    // eslint-disable-next-line no-new-func
    new Function(scriptMatch[1])();

    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(meta.getAttribute("content")).toBe("#0b1020");
  });

  it("ThemeProvider toggles strictly between light and dark (no auto/system mode) and updates data-theme", () => {
    function Probe() {
      const { theme, resolvedTheme, cycleTheme } = useTheme();
      return (
        <div>
          <span data-testid="theme">{theme}</span>
          <span data-testid="resolved">{resolvedTheme}</span>
          <button type="button" onClick={cycleTheme}>
            Cycle
          </button>
        </div>
      );
    }

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );

    expect(screen.getByTestId("theme").textContent).toBe("light");

    fireEvent.click(screen.getByText("Cycle")); // -> dark
    expect(screen.getByTestId("theme").textContent).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");

    fireEvent.click(screen.getByText("Cycle")); // -> light
    expect(screen.getByTestId("theme").textContent).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("useMotionMode resolves full / lite / off from reduced-motion and low-end heuristics", () => {
    expect(detectLowEndDevice({ deviceMemory: 2, hardwareConcurrency: 8 })).toBe(true);
    expect(detectLowEndDevice({ deviceMemory: 8, hardwareConcurrency: 4 })).toBe(true);
    expect(detectLowEndDevice({ deviceMemory: 8, hardwareConcurrency: 8, connection: { saveData: true } })).toBe(true);
    expect(detectLowEndDevice({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe(false);

    expect(computeMotionMode({ preference: "auto", prefersReduced: true, lowEnd: false })).toBe("off");
    expect(computeMotionMode({ preference: "auto", prefersReduced: false, lowEnd: true })).toBe("lite");
    expect(computeMotionMode({ preference: "full", prefersReduced: false, lowEnd: true })).toBe("full");
    expect(computeMotionMode({ preference: "reduced", prefersReduced: false, lowEnd: false })).toBe("off");

    function MotionProbe() {
      const { mode, setMotionPreference } = useMotionMode();
      return (
        <div>
          <span data-testid="motion">{mode}</span>
          <button type="button" onClick={() => setMotionPreference("reduced")}>
            Reduce
          </button>
        </div>
      );
    }

    render(<MotionProbe />);
    fireEvent.click(screen.getByText("Reduce"));
    expect(screen.getByTestId("motion").textContent).toBe("off");
    expect(document.documentElement.dataset.motion).toBe("off");
  });

  it("ToastProvider enforces max-3 queue and independent timers without resetting earlier toasts", () => {
    vi.useFakeTimers();

    function Trigger() {
      const toast = useToast();
      return (
        <div>
          <button type="button" onClick={() => toast.success("Toast 1", 2000)}>
            Add 1
          </button>
          <button type="button" onClick={() => toast.info("Toast 2", 4000)}>
            Add 2
          </button>
          <button type="button" onClick={() => toast.warning("Toast 3", 4000)}>
            Add 3
          </button>
          <button type="button" onClick={() => toast.error("Toast 4", 4000)}>
            Add 4
          </button>
        </div>
      );
    }

    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );

    fireEvent.click(screen.getByText("Add 1"));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(screen.getByText("Add 2"));

    // After 1100ms more (total 2100ms for Toast 1), Toast 1 auto-dismisses while Toast 2 stays
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByText("Toast 1")).toBeNull();
    expect(screen.getByText("Toast 2")).toBeTruthy();

    // Queue cap at 3: adding 3 more evicts oldest
    fireEvent.click(screen.getByText("Add 3"));
    fireEvent.click(screen.getByText("Add 4"));
    fireEvent.click(screen.getByText("Add 1"));
    expect(screen.getAllByRole("status").length).toBe(3);
  });

  it("Modal & Sheet stack scroll-lock safely, bind aria-labelledby, close on ESC, and restore focus", () => {
    const onOuterClose = vi.fn();
    const onInnerClose = vi.fn();

    const trigger = document.createElement("button");
    trigger.textContent = "Trigger";
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { rerender } = render(
      <>
        <Modal open={true} onClose={onOuterClose} title="Outer Modal">
          <p>Outer body</p>
        </Modal>
        <Sheet open={true} onClose={onInnerClose} title="Inner Sheet">
          <p>Inner body</p>
        </Sheet>
      </>
    );

    expect(getScrollLockCount()).toBe(2);
    expect(document.body.style.overflow).toBe("hidden");

    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(2);
    expect(dialogs[0].getAttribute("aria-labelledby")).toBeTruthy();

    // Closing inner Sheet leaves scroll locked for Outer Modal
    rerender(
      <>
        <Modal open={true} onClose={onOuterClose} title="Outer Modal">
          <p>Outer body</p>
        </Modal>
        <Sheet open={false} onClose={onInnerClose} title="Inner Sheet">
          <p>Inner body</p>
        </Sheet>
      </>
    );
    expect(getScrollLockCount()).toBe(1);
    expect(document.body.style.overflow).toBe("hidden");

    // ESC triggers outer close
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onOuterClose).toHaveBeenCalledTimes(1);

    // Closing outer unlocks scroll and restores focus to trigger
    rerender(
      <>
        <Modal open={false} onClose={onOuterClose} title="Outer Modal">
          <p>Outer body</p>
        </Modal>
        <Sheet open={false} onClose={onInnerClose} title="Inner Sheet">
          <p>Inner body</p>
        </Sheet>
      </>
    );
    expect(getScrollLockCount()).toBe(0);
    expect(document.body.style.overflow).toBe("");
    expect(document.activeElement).toBe(trigger);

    trigger.remove();
  });

  it("ErrorBoundary catches render crash and renders retry UI", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    function Boom() {
      throw new Error("Simulated crash");
    }

    render(
      <ErrorBoundary title="Route Failed">
        <Boom />
      </ErrorBoundary>
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("Route Failed")).toBeTruthy();
    expect(screen.getByText("Try Again")).toBeTruthy();
    spy.mockRestore();
  });
});
