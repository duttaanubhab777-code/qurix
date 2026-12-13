import { useEffect, useState } from "react";
import * as AuthModule from "../../context/AuthContext.jsx";
import qurixLogo from "../../assets/images/qurix-logo.png";
import qurixIcon from "../../assets/images/qurix-icon.png";

const SPLASH_SESSION_KEY = "qurix-splash-seen";
const MAX_AUTH_WAIT_MS = 6000;

/* Crisp, lightweight inline SVGs for orbiting study items */
function FlyingBookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H9a3 3 0 0 1 3 3v14a2.5 2.5 0 0 0-2.5-2.5H4.5A2.5 2.5 0 0 1 2 15V5.5Z" />
      <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H15a3 3 0 0 0-3 3v14a2.5 2.5 0 0 1 2.5-2.5h5A2.5 2.5 0 0 0 22 15V5.5Z" />
      <path d="M6 8h3M15 8h3M6 12h2.5M15.5 12H18" />
    </svg>
  );
}

function FlyingPenIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
      <path d="m13.5 6.5 4 4" />
      <path d="M14 20h6" />
    </svg>
  );
}

function FlyingNotebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <path d="M3.5 7h3M3.5 12h3M3.5 17h3" />
      <path d="M9.5 8h6M9.5 12h6M9.5 16h4" />
    </svg>
  );
}

function FlyingBoardIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2.5" y="4" width="19" height="12.5" rx="2" />
      <path d="M8 20l2-3.5M16 20l-2-3.5M12 16.5V20" />
      <path d="M6.5 9h5M6.5 12.5h3.5M14.5 9.5l3 3M17.5 9.5l-3 3" />
    </svg>
  );
}

const ORBIT_STUDY_ITEMS = [
  {
    id: "book",
    label: "Book",
    posClass: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2",
    badgeClass: "border-blue-500/35 bg-blue-500/15 text-blue-500 dark:text-blue-300",
    Icon: FlyingBookIcon,
  },
  {
    id: "pen",
    label: "Pen",
    posClass: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2",
    badgeClass: "border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-300",
    Icon: FlyingPenIcon,
  },
  {
    id: "notebook",
    label: "Notebook",
    posClass: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2",
    badgeClass: "border-emerald-500/35 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
    Icon: FlyingNotebookIcon,
  },
  {
    id: "board",
    label: "Board",
    posClass: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2",
    badgeClass: "border-violet-500/35 bg-violet-500/15 text-violet-600 dark:text-violet-300",
    Icon: FlyingBoardIcon,
  },
];

export default function SplashScreen({ forceShow = false, durationMs = 1350 }) {
  let authLoading = false;
  let serverWaking = false;
  try {
    const auth =
      typeof AuthModule.useOptionalAuth === "function"
        ? AuthModule.useOptionalAuth()
        : typeof AuthModule.useAuth === "function"
          ? AuthModule.useAuth()
          : null;
    authLoading = Boolean(auth?.loading);
    serverWaking = Boolean(auth?.serverWaking);
  } catch {
    authLoading = false;
    serverWaking = false;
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
    }, Math.max(durationMs + 400, MAX_AUTH_WAIT_MS));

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
      {/* Orbital Stage: Flying Book, Pen, Notebook & Board circling the Qurix Logo */}
      <div className="relative flex h-[240px] w-[240px] items-center justify-center sm:h-[300px] sm:w-[300px]">
        {/* Soft GPU-composited halo */}
        <div
          aria-hidden="true"
          className="qurix-splash-halo pointer-events-none absolute inset-10 rounded-full bg-primary/18 blur-3xl"
        />

        {/* Outer Orbit Ring (Book, Pen, Notebook, Board flying around the logo) */}
        <div
          aria-hidden="true"
          className="qurix-orbit-cw pointer-events-none absolute inset-2 rounded-full border border-dashed border-primary/28"
        >
          {ORBIT_STUDY_ITEMS.map(({ id, label, posClass, badgeClass, Icon }, idx) => (
            <div key={id} className={`absolute ${posClass}`}>
              <div className="qurix-orbit-counter-cw">
                <div
                  style={{ "--bi": idx }}
                  title={label}
                  data-orbit-item={id}
                  className={`qurix-orbit-bob flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border shadow-md backdrop-blur-md ${badgeClass}`}
                >
                  <Icon />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Inner Counter-Rotating Orbit Ring with glowing study sparks */}
        <div
          aria-hidden="true"
          className="qurix-orbit-ccw pointer-events-none absolute inset-10 sm:inset-12 rounded-full border border-primary/18"
        >
          <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary shadow-sm" />
          <span className="absolute right-0 top-1/2 h-2 w-2 translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400 shadow-sm" />
          <span className="absolute left-1/2 bottom-0 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-emerald-400 shadow-sm" />
          <span className="absolute left-0 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet-400 shadow-sm" />
        </div>

        {/* Centerpiece: app icon inside the orbit */}
        <img src={qurixIcon} alt="" className="relative z-10 h-20 w-20 rounded-2xl bg-white p-2 shadow-xl sm:h-24 sm:w-24" />
      </div>

      {/* Full logo, large enough for its tagline to be readable */}
      <div className="qurix-splash-logo mt-8 rounded-3xl bg-white p-1 shadow-xl">
        <img
          src={qurixLogo}
          alt="Qurix — Practice Smarter, Score Better"
          width="600"
          height="270"
          decoding="async"
          className="h-auto w-[min(86vw,440px,58vh)] object-contain"
        />
      </div>

      {/* Multi-Ring Kinetic Spinner + Progress Bar + Server Wake-Up Status */}
      <div className="mt-4 flex flex-col items-center px-6">
        <div className="h-1.5 w-48 overflow-hidden rounded-full bg-surface-3/80 sm:w-56">
          <div className="qurix-splash-bar-fill h-full w-full rounded-full bg-primary" />
        </div>

        <div className="mt-4 flex items-center gap-2.5 text-xs font-bold text-muted">
          {/* Dual counter-rotating kinetic spinner */}
          <span className="relative inline-flex h-5 w-5 shrink-0 items-center justify-center" aria-hidden="true">
            <span className="qurix-spinner-ring-outer absolute inset-0 rounded-full border-2 border-primary/25 border-t-primary" />
            <span className="qurix-spinner-ring-inner absolute inset-1 rounded-full border-2 border-warning/25 border-b-warning" />
          </span>

          <span>
            {serverWaking
              ? "Waking up the server. Please wait..."
              : "Loading your workspace..."}
          </span>

          {/* Pulsing rhythm dots */}
          <span className="inline-flex items-center gap-0.5" aria-hidden="true">
            <span style={{ "--di": 0 }} className="qurix-spinner-dot h-1 w-1 rounded-full bg-primary" />
            <span style={{ "--di": 1 }} className="qurix-spinner-dot h-1 w-1 rounded-full bg-primary" />
            <span style={{ "--di": 2 }} className="qurix-spinner-dot h-1 w-1 rounded-full bg-primary" />
          </span>
        </div>

      </div>
    </div>
  );
}
