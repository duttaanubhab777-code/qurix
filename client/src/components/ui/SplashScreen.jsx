import { useEffect, useState } from "react";
import * as AuthModule from "../../context/AuthContext.jsx";
import qurixLogo from "../../assets/images/qurix-logo.png";

const SPLASH_SESSION_KEY = "qurix-splash-seen";
const MAX_AUTH_WAIT_MS = 4500;

export default function SplashScreen({ forceShow = false, durationMs = 950 }) {
  let authLoading = false;
  try {
    const auth =
      typeof AuthModule.useOptionalAuth === "function"
        ? AuthModule.useOptionalAuth()
        : typeof AuthModule.useAuth === "function"
          ? AuthModule.useAuth()
          : null;
    authLoading = Boolean(auth?.loading);
  } catch {
    authLoading = false;
  }

  const [phase, setPhase] = useState(() => {
    if (forceShow) return "visible";
    if (typeof window === "undefined") return "done";
    if (import.meta?.env?.MODE === "test") return "done";
    try {
      if (window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1") {
        return "done";
      }
    } catch {
      // ignore sessionStorage errors
    }
    return "visible";
  });

  const [minElapsed, setMinElapsed] = useState(false);
  const [maxTimedOut, setMaxTimedOut] = useState(false);

  // Enforce minimum smooth splash animation time and a hard safety ceiling
  useEffect(() => {
    if (phase !== "visible") return undefined;

    const minTimer = window.setTimeout(() => {
      setMinElapsed(true);
    }, durationMs);

    const safetyTimer = window.setTimeout(() => {
      setMaxTimedOut(true);
    }, Math.max(durationMs + 300, MAX_AUTH_WAIT_MS));

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(safetyTimer);
    };
  }, [phase, durationMs]);

  // Only fade out once BOTH the minimum animation AND initial auth check have finished
  useEffect(() => {
    if (phase !== "visible") return undefined;
    if (!minElapsed) return undefined;
    if (authLoading && !maxTimedOut) return undefined;

    setPhase("exiting");
    return undefined;
  }, [phase, minElapsed, authLoading, maxTimedOut]);

  useEffect(() => {
    if (phase !== "exiting") return undefined;

    const doneTimer = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
      } catch {
        // ignore storage errors
      }
      setPhase("done");
    }, 320);

    return () => window.clearTimeout(doneTimer);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <div
      role="status"
      aria-label="Loading Qurix"
      className={`qurix-splash ${phase === "exiting" ? "qurix-splash-exit" : ""}`}
    >
      <div className="relative flex flex-col items-center px-6">
        {/* Soft GPU-composited halo */}
        <div
          aria-hidden="true"
          className="qurix-splash-halo pointer-events-none absolute -inset-10 rounded-full bg-primary/18 blur-3xl"
        />

        {/* Large Qurix logo card with "Practice Smarter, Score Better" */}
        <div className="qurix-splash-logo relative rounded-3xl bg-white/98 px-7 py-5 shadow-xl ring-1 ring-black/8 sm:px-9 sm:py-6">
          <img
            src={qurixLogo}
            alt="Qurix — Practice Smarter, Score Better"
            width="280"
            height="92"
            decoding="async"
            className="h-20 w-auto object-contain sm:h-24"
          />
        </div>

        {/* Sleek animated loading bar */}
        <div className="mt-7 h-1.5 w-44 overflow-hidden rounded-full bg-surface-3/80 sm:w-52">
          <div className="qurix-splash-bar-fill h-full w-full rounded-full bg-primary" />
        </div>

        <p className="mt-3 text-xs font-bold tracking-widest uppercase text-muted animate-fade-up">
          Practice Smarter • Score Better
        </p>
      </div>
    </div>
  );
}
