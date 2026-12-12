import { useCallback, useEffect, useState } from "react";

export const MOTION_STORAGE_KEY = "qurix-motion";
export const VALID_MOTION_PREFS = ["auto", "full", "reduced"];

export const detectLowEndDevice = (nav = typeof navigator !== "undefined" ? navigator : null) => {
  if (!nav) return false;
  const lowMem = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
  const lowCpu =
    typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 4;
  const saveData = Boolean(nav.connection && nav.connection.saveData);
  return lowMem || lowCpu || saveData;
};

export const readStoredMotionPref = () => {
  try {
    const raw = window.localStorage.getItem(MOTION_STORAGE_KEY);
    return VALID_MOTION_PREFS.includes(raw) ? raw : "auto";
  } catch {
    return "auto";
  }
};

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined" || !window.matchMedia) return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => setReduced(Boolean(e.matches));
    setReduced(mq.matches);
    if (mq.addEventListener) {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

export const computeMotionMode = ({
  preference = "auto",
  prefersReduced = false,
  lowEnd = false,
  longFrameDetected = false,
}) => {
  if (preference === "reduced" || prefersReduced) return "off";
  if (preference === "full") return "full";
  if (lowEnd || longFrameDetected) return "lite";
  return "full";
};

/**
 * Resolves <html data-motion="full|lite|off"> using user preference,
 * OS prefers-reduced-motion, low-end hardware heuristics, and a 500ms boot rAF probe.
 */
export function useMotionMode(userMotionPref = null) {
  const prefersReduced = useReducedMotion();
  const [preference, setPreferenceState] = useState(() =>
    VALID_MOTION_PREFS.includes(userMotionPref)
      ? userMotionPref
      : readStoredMotionPref()
  );
  const [longFrameDetected, setLongFrameDetected] = useState(false);

  useEffect(() => {
    if (VALID_MOTION_PREFS.includes(userMotionPref) && userMotionPref !== preference) {
      setPreferenceState(userMotionPref);
    }
  }, [userMotionPref, preference]);

  // Lightweight 500ms boot rAF probe for dropped frames on slow devices
  useEffect(() => {
    if (
      preference !== "auto" ||
      prefersReduced ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    ) {
      return undefined;
    }

    let rafId = 0;
    let start = 0;
    let last = 0;
    let slowFrames = 0;

    const tick = (ts) => {
      if (!start) {
        start = ts;
        last = ts;
      } else {
        const dt = ts - last;
        last = ts;
        if (dt > 50) slowFrames += 1;
      }
      if (ts - start < 500 && slowFrames < 3) {
        rafId = window.requestAnimationFrame(tick);
      } else if (slowFrames >= 3) {
        setLongFrameDetected(true);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [preference, prefersReduced]);

  const lowEnd = detectLowEndDevice();
  const mode = computeMotionMode({
    preference,
    prefersReduced,
    lowEnd,
    longFrameDetected,
  });

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.motion = mode;
    }
  }, [mode]);

  const setMotionPreference = useCallback((nextPref) => {
    if (!VALID_MOTION_PREFS.includes(nextPref)) return;
    setPreferenceState(nextPref);
    try {
      window.localStorage.setItem(MOTION_STORAGE_KEY, nextPref);
    } catch {
      // ignore storage errors
    }
  }, []);

  return {
    mode,
    preference,
    setMotionPreference,
    isFull: mode === "full",
    isLite: mode === "lite",
    isOff: mode === "off",
  };
}

// Single shared IntersectionObserver registry per option signature (§6.3 / §6.4)
const observerPool = new Map();

function getSharedObserver(threshold, rootMargin) {
  const key = `${threshold}|${rootMargin}`;
  if (observerPool.has(key)) return observerPool.get(key);

  const callbacks = new Map();
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const cb = callbacks.get(entry.target);
        if (cb) cb(entry);
      }
    },
    { threshold, rootMargin }
  );

  const entry = { io, callbacks };
  observerPool.set(key, entry);
  return entry;
}

export function useInView(ref, { threshold = 0.1, rootMargin = "0px", once = true } = {}) {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref?.current;
    if (!node) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return undefined;
    }

    const { io, callbacks } = getSharedObserver(threshold, rootMargin);
    callbacks.set(node, (entry) => {
      if (entry.isIntersecting) {
        setInView(true);
        if (once) {
          io.unobserve(node);
          callbacks.delete(node);
        }
      } else if (!once) {
        setInView(false);
      }
    });
    io.observe(node);

    return () => {
      io.unobserve(node);
      callbacks.delete(node);
    };
  }, [ref, threshold, rootMargin, once]);

  return inView;
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return online;
}
