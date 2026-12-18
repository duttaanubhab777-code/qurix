/**
 * Crisp custom SVG badges & accurate logos for every Fun Arena.
 * Replaces raw OS emojis with consistent, sharp vector artwork across mobile & desktop.
 */

const SIZE_MAP = {
  xs: { box: "h-5 w-5 rounded-md", svg: "h-3.5 w-3.5" },
  sm: { box: "h-6 w-6 rounded-lg", svg: "h-4 w-4" },
  md: { box: "h-10 w-10 rounded-xl", svg: "h-5 w-5" },
  lg: { box: "h-12 w-12 rounded-2xl", svg: "h-6 w-6" },
};

function MarvelLogo({ size = "md" }) {
  const compact = size === "xs" || size === "sm";
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-full w-full"
      aria-hidden="true"
      fill="none"
    >
      <rect width="40" height="40" rx="10" fill="#E62429" />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="9"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.2"
      />
      {compact ? (
        <text
          x="20"
          y="26.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Impact, 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif"
          fontWeight="900"
          fontSize="21"
          letterSpacing="-0.5"
        >
          M
        </text>
      ) : (
        <>
          <text
            x="20"
            y="21.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Impact, 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif"
            fontWeight="900"
            fontSize="10.2"
            letterSpacing="0.35"
          >
            MARVEL
          </text>
          <line
            x1="6"
            y1="24.5"
            x2="34"
            y2="24.5"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="0.9"
          />
          <text
            x="20"
            y="31.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="'Helvetica Neue', Arial, sans-serif"
            fontWeight="800"
            fontSize="5.2"
            letterSpacing="1.35"
          >
            STUDIOS
          </text>
        </>
      )}
    </svg>
  );
}

const ARENA_THEMES = {
  cricket: {
    bg: "bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {/* Cricket bat */}
        <path d="M14.5 4.5 19.5 9.5 10.5 18.5 5.5 13.5Z" />
        <path d="M5.5 13.5 3.2 15.8a1.2 1.2 0 0 0 0 1.7l3.3 3.3a1.2 1.2 0 0 0 1.7 0l2.3-2.3" />
        <path d="M17 7 20.5 3.5" />
        {/* Cricket leather ball with seam */}
        <circle cx="17.5" cy="17.5" r="3" fill="#DC2626" stroke="#DC2626" />
        <path d="M15.7 15.7c1.2 1.2 2.4 2.4 3.6 3.6" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="1.2 1.2" />
      </svg>
    ),
  },
  "sports-trivia": {
    bg: "bg-emerald-500/12 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300",
    render: (cls) => ARENA_THEMES.cricket.render(cls),
  },
  anime: {
    bg: "bg-pink-500/12 text-pink-600 dark:bg-pink-500/20 dark:text-pink-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" aria-hidden="true">
        {/* 5-petal Sakura blossom */}
        <g fill="currentColor" opacity="0.9">
          <path d="M12 2.5c1.8 1.9 2.2 4.3 0 6.5-2.2-2.2-1.8-4.6 0-6.5Z" />
          <path d="M21 9.2c-1.1 2.3-3.2 3.5-6.2 2.1 1.4-2.8 3.8-3.2 6.2-2.1Z" />
          <path d="M17.6 20c-2.5-.3-4.3-1.9-3.9-5.1 3.1.4 4.2 2.5 3.9 5.1Z" />
          <path d="M6.4 20c-.3-2.6.8-4.7 3.9-5.1.4 3.2-1.4 4.8-3.9 5.1Z" />
          <path d="M3 9.2c2.4-1.1 4.8-.7 6.2 2.1-3 1.4-5.1.2-6.2-2.1Z" />
        </g>
        <circle cx="12" cy="12" r="2" fill="#FDE047" />
      </svg>
    ),
  },
  football: {
    bg: "bg-blue-500/12 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <polygon points="12,7.6 15.8,10.4 14.3,14.8 9.7,14.8 8.2,10.4" fill="currentColor" fillOpacity="0.85" />
        <path d="M12 7.6V3.2M15.8 10.4l4.5-1.5M14.3 14.8l2.8 3.9M9.7 14.8l-2.8 3.9M8.2 10.4L3.7 8.9" />
      </svg>
    ),
  },
  "movies-music": {
    bg: "bg-violet-500/12 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 13v-1a8 8 0 0 1 16 0v1" />
        <rect x="3" y="13" width="4" height="6" rx="1.8" fill="currentColor" fillOpacity="0.2" />
        <rect x="17" y="13" width="4" height="6" rx="1.8" fill="currentColor" fillOpacity="0.2" />
        <path d="M11 16.5V11l4-1v5.5" />
        <circle cx="9.8" cy="16.5" r="1.2" fill="currentColor" />
        <circle cx="13.8" cy="15.5" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
  "pop-culture-fun": {
    bg: "bg-amber-500/14 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {/* Gamepad + Pop Star */}
        <path d="M6.5 9h11a3.5 3.5 0 0 1 3.4 4.3l-.7 3a2.5 2.5 0 0 1-4.2 1.2L14 15.5h-4l-2 2a2.5 2.5 0 0 1-4.2-1.2l-.7-3A3.5 3.5 0 0 1 6.5 9Z" fill="currentColor" fillOpacity="0.14" />
        <path d="M8.5 11.5v3M7 13h3" />
        <circle cx="15.5" cy="12.2" r="0.8" fill="currentColor" />
        <circle cx="17.2" cy="13.8" r="0.8" fill="currentColor" />
        <path d="M12 3.5v2M9 4.5l1 1.4M15 4.5l-1 1.4" />
      </svg>
    ),
  },
  "general-knowledge": {
    bg: "bg-cyan-500/12 text-cyan-600 dark:bg-cyan-500/20 dark:text-cyan-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 18h6M10 21h4" />
        <path d="M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.3 1.5 1.3 2.4h5c0-.9.6-1.8 1.3-2.4A6 6 0 0 0 12 3Z" fill="currentColor" fillOpacity="0.14" />
        <path d="M12 7v3l2 1.2" />
      </svg>
    ),
  },
  "science-tech": {
    bg: "bg-sky-500/12 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)" />
        <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)" />
      </svg>
    ),
  },
  "puzzles-riddles": {
    bg: "bg-orange-500/12 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 4a2 2 0 1 1 4 0h3a2 2 0 0 1 2 2v3a2 2 0 1 1 0 4v3a2 2 0 0 1-2 2h-3a2 2 0 1 0-4 0H7a2 2 0 0 1-2-2v-3a2 2 0 1 0 0-4V6a2 2 0 0 1 2-2h3Z" fill="currentColor" fillOpacity="0.14" />
      </svg>
    ),
  },
  "history-geo": {
    bg: "bg-teal-500/12 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300",
    render: (cls) => (
      <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.1" />
        <path d="M3.6 9h16.8M3.6 15h16.8" />
        <path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18" />
      </svg>
    ),
  },
};

function DefaultArenaSvg({ cls }) {
  return (
    <svg viewBox="0 0 24 24" className={cls} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

export default function FunArenaIcon({ slug = "", size = "md", className = "" }) {
  const key = String(slug || "").trim().toLowerCase();
  const dims = SIZE_MAP[size] || SIZE_MAP.md;

  if (key === "marvel-studios" || key.includes("marvel")) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden shadow-2xs ${dims.box} ${className}`}
      >
        <MarvelLogo size={size} />
      </span>
    );
  }

  const theme = ARENA_THEMES[key];
  if (theme) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center ${dims.box} ${theme.bg} ${className}`}
      >
        {theme.render(dims.svg)}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center bg-primary/12 text-primary ${dims.box} ${className}`}
    >
      <DefaultArenaSvg cls={dims.svg} />
    </span>
  );
}
