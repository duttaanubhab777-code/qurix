import { useEffect, useState } from "react";
import * as AuthModule from "../../context/AuthContext.jsx";
import { QurixLogoMark, OrbitSpinner } from "./BrandAssets.jsx";
import logoFullSvg from "../../assets/svg/logo-full.svg";

const SPLASH_SESSION_KEY = "qurix-splash-seen";
const MAX_AUTH_WAIT_MS = 6000;

function FlyingBookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4h7a2 2 0 0 1 1 2 2 2 0 0 1 1-2h7v15h-7l-1 2-1-2H4z" />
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
      <path d="M7 3h10v6a5 5 0 0 1-10 0zM5 5H3v2a3 3 0 0 0 3 3m13-5h2v2a3 3 0 0 1-3 3M12 14v4m-4 3h8" />
    </svg>
  );
}

function FlyingBoardIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20V11h4v9zm6 0V4h4v16zm6 0v-6h4v6z" />
    </svg>
  );
}

const ORBIT_STUDY_ITEMS = [
  {
    id: "book",
    label: "Book",
    posClass: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2",
    badgeClass: "border-line bg-[var(--pastel-sky)] text-fg",
    Icon: FlyingBookIcon,
  },
  {
    id: "pen",
    label: "Pen",
    posClass: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2",
    badgeClass: "border-line bg-[var(--pastel-gold)] text-fg",
    Icon: FlyingPenIcon,
  },
  {
    id: "notebook",
    label: "Notebook",
    posClass: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2",
    badgeClass: "border-line bg-[var(--pastel-mint)] text-fg",
    Icon: FlyingNotebookIcon,
  },
  {
    id: "board",
    label: "Board",
    posClass: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2",
    badgeClass: "border-line bg-[var(--pastel-coral)] text-fg",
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
      // ignore
    }
    return "visible";
  });

  const [minElapsed, setMinElapsed] = useState(false);
  const [maxTimedOut, setMaxTimedOut] = useState(false);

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
        // ignore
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
      <div className="relative flex h-[220px] w-[220px] items-center justify-center sm:h-[260px] sm:w-[260px]">
        {/* Outer Orbit Ring */}
        <div
          aria-hidden="true"
          className="qurix-orbit-cw pointer-events-none absolute inset-2 rounded-full border-2 border-dashed border-line/40"
        >
          {ORBIT_STUDY_ITEMS.map(({ id, label, posClass, badgeClass, Icon }, idx) => (
            <div key={id} className={`absolute ${posClass}`}>
              <div className="qurix-orbit-counter-cw">
                <div
                  style={{ "--bi": idx }}
                  title={label}
                  data-orbit-item={id}
                  className={`qurix-orbit-bob flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border-[1.5px] shadow-[var(--shadow-pill)] ${badgeClass}`}
                >
                  <Icon />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Centerpiece: Brand Q Mark */}
        <div className="relative z-10 flex h-24 w-24 items-center justify-center rounded-3xl border-[1.5px] border-line bg-[var(--pastel-butter)] p-3 shadow-[var(--shadow-1)] sm:h-28 sm:w-28">
          <QurixLogoMark className="h-16 w-16 sm:h-20 sm:w-20" />
        </div>
      </div>

      {/* Full Logo + Tagline */}
      <div className="qurix-splash-logo mt-6 flex flex-col items-center">
        <img src={logoFullSvg} alt="Qurix — Practice Smarter, Score Better" width="252" height="90" decoding="async" className="h-14 w-auto object-contain sm:h-16" />
        <p className="mt-1.5 font-display text-sm font-bold text-fg-muted">
          Your dream. Our quiz.
        </p>
      </div>

      {/* Brand Orbit Spinner + Status */}
      <div className="mt-5 flex flex-col items-center px-6">
        <div className="h-2.5 w-48 overflow-hidden rounded-full border border-line bg-[var(--track)] sm:w-56">
          <div className="qurix-splash-bar-fill h-full w-full rounded-full bg-[var(--cta)]" />
        </div>

        <div className="mt-4 flex items-center gap-2.5 text-xs font-bold text-muted">
          <OrbitSpinner className="h-7 w-7" label="Loading" />
          <span>
            {serverWaking
              ? "Waking up the server. Please wait..."
              : "Loading your workspace..."}
          </span>
        </div>
      </div>
    </div>
  );
}
