/**
 * Qurix Strict Exam Lockdown & Proctoring Utilities
 *
 * Enforced across ALL tests (Practice & Mock):
 * - Native Capacitor FLAG_SECURE privacy screen bridge (blocks OS screenshots & screen recording in APK)
 * - Native Capacitor App plugin lifecycle bridge (detects incoming calls / backgrounding in APK)
 * - Split-screen & small-window / freeform-window detector (safe against mobile virtual keyboard)
 * - Screenshot, print, copy, and DevTools shortcut blocker
 * - Keepalive submit fallback so auto-submit survives sudden tab suspension / incoming calls
 */

export const PROCTORING_STRIKE_KEYS = [
  "tabSwitchCount",
  "fullscreenExitCount",
  "windowBlurCount",
  "screenshotAttemptCount",
  "splitScreenCount",
  "floatingWindowCount",
  "callOrBackgroundCount",
];

export const countProctoringStrikes = (proctoring = {}) => {
  if (!proctoring || typeof proctoring !== "object") return 0;
  return PROCTORING_STRIKE_KEYS.reduce(
    (sum, key) => sum + Number(proctoring[key] || 0),
    0
  );
};

/**
 * Enable OS-level FLAG_SECURE when running inside Capacitor Android/iOS wrapper.
 * Safely no-ops on regular web browsers.
 */
export const enableNativePrivacyScreen = async () => {
  try {
    const plugins = window?.Capacitor?.Plugins;
    if (!plugins) return false;
    if (typeof plugins.PrivacyScreen?.enable === "function") {
      await plugins.PrivacyScreen.enable();
      return true;
    }
    if (typeof plugins.ScreenProtection?.enable === "function") {
      await plugins.ScreenProtection.enable();
      return true;
    }
  } catch {
    // Ignore native bridge errors on web or unsupported platforms
  }
  return false;
};

/**
 * Disable OS-level FLAG_SECURE when exiting or submitting the test.
 */
export const disableNativePrivacyScreen = async () => {
  try {
    const plugins = window?.Capacitor?.Plugins;
    if (!plugins) return false;
    if (typeof plugins.PrivacyScreen?.disable === "function") {
      await plugins.PrivacyScreen.disable();
      return true;
    }
    if (typeof plugins.ScreenProtection?.disable === "function") {
      await plugins.ScreenProtection.disable();
      return true;
    }
  } catch {
    // Ignore
  }
  return false;
};

/**
 * Subscribe to Capacitor native App background/foreground state changes
 * (catches incoming phone calls, home button, recents switcher on Android/iOS).
 */
export const subscribeCapacitorAppState = (onBackground, onForeground) => {
  let handle = null;
  let disposed = false;

  try {
    const appPlugin = window?.Capacitor?.Plugins?.App;
    if (typeof appPlugin?.addListener === "function") {
      Promise.resolve(
        appPlugin.addListener("appStateChange", ({ isActive }) => {
          if (disposed) return;
          if (!isActive) {
            onBackground?.();
          } else {
            onForeground?.();
          }
        })
      )
        .then((listenerHandle) => {
          if (disposed) {
            listenerHandle?.remove?.();
          } else {
            handle = listenerHandle;
          }
        })
        .catch(() => {});
    }
  } catch {
    // Ignore on web
  }

  return () => {
    disposed = true;
    try {
      handle?.remove?.();
    } catch {
      // Ignore
    }
  };
};

const isTextInputFocused = () => {
  if (typeof document === "undefined") return false;
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || Boolean(el.isContentEditable);
};

/**
 * Detect Split-Screen, Android Pop-up/Freeform Small Window, or resized Desktop small window.
 * Safely ignores mobile virtual keyboard height reductions while typing answers.
 */
export const isSmallOrSplitWindow = () => {
  if (typeof window === "undefined" || !window.screen) return false;

  const availW = window.screen.availWidth || window.screen.width || 0;
  const availH = window.screen.availHeight || window.screen.height || 0;
  if (availW < 280 || availH < 400) return false;

  const innerW = window.innerWidth || 0;
  const innerH = window.innerHeight || 0;
  const outerH =
    window.outerHeight && window.outerHeight >= innerH ? window.outerHeight : innerH;

  const widthRatio = innerW / availW;
  const heightRatio = outerH / availH;

  // Horizontal split-screen or narrow pop-up window (never caused by virtual keyboard)
  if (widthRatio < 0.82) {
    return true;
  }

  // If user is actively typing or soft keyboard shrank visualViewport, skip vertical check
  const vvHeight = window.visualViewport?.height || innerH;
  const keyboardLikelyOpen = isTextInputFocused() || vvHeight < innerH * 0.85;
  if (keyboardLikelyOpen) {
    return false;
  }

  // Vertical split-screen (Android top/bottom split is ~0.45-0.50) or small freeform window
  if (heightRatio < 0.7) {
    return true;
  }

  return false;
};

/**
 * Detect screenshot, print, save, copy, and DevTools keyboard shortcuts.
 * Returns violation category ("SCREENSHOT" | "COPY_PRINT" | "DEVTOOLS") or null.
 */
export const getBlockedExamShortcut = (e) => {
  if (!e) return null;
  const key = String(e.key || "");
  const code = String(e.code || "");
  const lower = key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;

  if (key === "PrintScreen" || code === "PrintScreen" || e.keyCode === 44) {
    return "SCREENSHOT";
  }

  // macOS Cmd+Shift+3/4/5 and Windows/Browser Ctrl/Meta+Shift+S
  if (mod && e.shiftKey && ["3", "4", "5", "s"].includes(lower)) {
    return "SCREENSHOT";
  }

  // DevTools shortcuts
  if (
    key === "F12" ||
    (mod && e.shiftKey && ["i", "j", "c"].includes(lower))
  ) {
    return "DEVTOOLS";
  }

  // Print / Save / View-source always blocked
  if (mod && ["p", "s", "u"].includes(lower)) {
    return "COPY_PRINT";
  }

  // Copy / Cut blocked outside editable answer inputs
  if (mod && ["c", "x"].includes(lower) && !isTextInputFocused()) {
    return "COPY_PRINT";
  }

  return null;
};

/**
 * Fire-and-forget keepalive submission so auto-submit survives abrupt
 * incoming phone calls, tab closes, or OS background suspension.
 */
export const sendKeepaliveSubmit = (attemptId, payload = {}) => {
  if (!attemptId || typeof fetch !== "function") return;
  const baseUrl = (import.meta.env.VITE_API_URL || "/api/v1").replace(/\/+$/, "");
  try {
    fetch(`${baseUrl}/attempts/${attemptId}/submit`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // Ignore keepalive errors; regular handleSubmit also runs
  }
};
