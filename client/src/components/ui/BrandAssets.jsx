/**
 * Qurix Design v2 Brand Assets
 * Exact vector SVGs from qurix-design-v2-assets.zip:
 * - QurixLogoFull, QurixLogoMark
 * - QurixOwl mascot & MascotBanner speech strip
 * - OrbitSpinner, OmrSpinner, BookSpinner
 */

export function QurixLogoMark({ className = "h-9 w-9", ...rest }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 82 90"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      <g fill="none" strokeLinecap="round">
        <circle cx="40" cy="48" r="24" stroke="#1d1a16" strokeWidth="18" />
        <path d="M54 62 71 79" stroke="#1d1a16" strokeWidth="16" />
        <circle cx="40" cy="48" r="24" stroke="#f28c18" strokeWidth="12" />
        <path d="M54 62 71 79" stroke="#ffd23f" strokeWidth="10" />
      </g>
      <g stroke="#1d1a16" strokeWidth="3" strokeLinejoin="round">
        <path d="M11 21 40 8l29 13-29 11z" fill="#101c52" />
        <path d="M63 24v17" fill="none" />
        <circle cx="63" cy="43" r="4" fill="#ffd23f" />
      </g>
    </svg>
  );
}

export function QurixLogoFull({ className = "h-10 w-auto", ...rest }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 252 90"
      role="img"
      aria-label="Qurix"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      <g fill="none" strokeLinecap="round">
        <circle cx="40" cy="48" r="24" stroke="#1d1a16" strokeWidth="18" />
        <path d="M54 62 71 79" stroke="#1d1a16" strokeWidth="16" />
        <circle cx="40" cy="48" r="24" stroke="#f28c18" strokeWidth="12" />
        <path d="M54 62 71 79" stroke="#ffd23f" strokeWidth="10" />
      </g>
      <g stroke="#1d1a16" strokeWidth="3" strokeLinejoin="round">
        <path d="M11 21 40 8l29 13-29 11z" fill="#101c52" />
        <path d="M63 24v17" fill="none" />
        <circle cx="63" cy="43" r="4" fill="#ffd23f" />
      </g>
      <g fill="currentColor">
        <path
          transform="translate(84.0,73) scale(0.066,-0.066)"
          d="M613 558V0H442V76Q416 39 371.5 16.5Q327 -6 273 -6Q209 -6 160.0 22.5Q111 51 84.0 105.0Q57 159 57 232V558H227V255Q227 199 256.0 168.0Q285 137 334 137Q384 137 413.0 168.0Q442 199 442 255V558Z"
        />
        <path
          transform="translate(128.484,73) scale(0.066,-0.066)"
          d="M408 564V383H361Q297 383 265.0 355.5Q233 328 233 259V0H62V558H233V465Q263 511 308.0 537.5Q353 564 408 564Z"
        />
        <path
          transform="translate(156.732,73) scale(0.066,-0.066)"
          d="M46 708Q46 748 74.5 774.5Q103 801 148 801Q192 801 220.5 774.5Q249 748 249 708Q249 669 220.5 642.5Q192 616 148 616Q103 616 74.5 642.5Q46 669 46 708ZM233 558V0H62V558Z"
        />
        <path
          transform="translate(176.202,73) scale(0.066,-0.066)"
          d="M392 0 285 155 195 0H10L194 285L5 558H197L304 404L394 558H579L392 277L584 0Z"
        />
      </g>
    </svg>
  );
}

/**
 * Friendly Qurix graduation-cap owl mascot from the Design v2 screens.
 */
export function QurixOwl({ className = "h-12 w-12", ...rest }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      {/* Body */}
      <ellipse cx="60" cy="72" rx="34" ry="38" fill="#f28c18" stroke="#1d1a16" strokeWidth="5" />
      {/* Belly */}
      <ellipse cx="60" cy="84" rx="20" ry="21" fill="#ffe3b8" stroke="#1d1a16" strokeWidth="4" />
      {/* Graduation cap */}
      <path d="M16 34 60 14l44 20-44 16z" fill="#1d1a16" stroke="#1d1a16" strokeWidth="3" strokeLinejoin="round" />
      <path d="M35 42v10c0 5 11 9 25 9s25-4 25-9V42" fill="#1d1a16" />
      {/* Eyes */}
      <circle cx="46" cy="58" r="14" fill="#ffffff" stroke="#1d1a16" strokeWidth="4.5" />
      <circle cx="74" cy="58" r="14" fill="#ffffff" stroke="#1d1a16" strokeWidth="4.5" />
      <circle cx="48" cy="58" r="6" fill="#1d1a16" />
      <circle cx="72" cy="58" r="6" fill="#1d1a16" />
      <circle cx="46" cy="55.5" r="2" fill="#ffffff" />
      <circle cx="70" cy="55.5" r="2" fill="#ffffff" />
      {/* Beak */}
      <path d="M53 67h14l-7 13z" fill="#ffd23f" stroke="#1d1a16" strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Mascot speech strip used atop Dashboard, Practice, Result Review, and Profile.
 */
export function MascotBanner({ children, className = "" }) {
  return (
    <div className={`qx-mascot-banner ${className}`}>
      <QurixOwl className="h-12 w-12 sm:h-13 sm:w-13" />
      <div className="qx-mascot-bubble">{children}</div>
    </div>
  );
}

/**
 * Animated SVG Spinners from qurix-design-v2-assets.zip
 */
export function OrbitSpinner({ className = "h-10 w-10", label = "Loading" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      role="status"
      aria-label={label}
      className={`shrink-0 ${className}`}
    >
      <circle cx="50" cy="50" r="26" fill="none" stroke="#ffe3b8" strokeWidth="11" />
      <g>
        <path
          d="M50 24a26 26 0 0 1 26 26"
          fill="none"
          stroke="#f28c18"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path d="M36 12l14-7 14 7-14 6z" fill="#101c52" stroke="#1d1a16" strokeWidth="2" />
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 50 50"
          to="360 50 50"
          dur="1.1s"
          repeatCount="indefinite"
        />
      </g>
    </svg>
  );
}

export function OmrSpinner({ className = "h-10 w-10", label = "Loading" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      role="status"
      aria-label={label}
      className={`shrink-0 ${className}`}
    >
      <circle cx="18" cy="50" r="11" fill="#fff" stroke="#1d1a16" strokeWidth="3" />
      <circle cx="18" cy="50" r="6" fill="#f28c18">
        <animate attributeName="r" values="0;8;0" dur="1.2s" begin="0.0s" repeatCount="indefinite" />
      </circle>
      <circle cx="50" cy="50" r="11" fill="#fff" stroke="#1d1a16" strokeWidth="3" />
      <circle cx="50" cy="50" r="6" fill="#f28c18">
        <animate attributeName="r" values="0;8;0" dur="1.2s" begin="0.2s" repeatCount="indefinite" />
      </circle>
      <circle cx="82" cy="50" r="11" fill="#fff" stroke="#1d1a16" strokeWidth="3" />
      <circle cx="82" cy="50" r="6" fill="#f28c18">
        <animate attributeName="r" values="0;8;0" dur="1.2s" begin="0.4s" repeatCount="indefinite" />
      </circle>
    </svg>
  );
}

export function BookSpinner({ className = "h-10 w-10", label = "Loading" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      role="status"
      aria-label={label}
      className={`shrink-0 ${className}`}
    >
      <g stroke="#1d1a16" strokeWidth="3" strokeLinejoin="round">
        <path
          d="M50 30Q30 20 10 28v46q20-8 40 2 20-10 40-2V28q-20-8-40 2z"
          fill="#ffe9b0"
        />
        <path d="M50 30v46" />
        <path fill="#fff" d="M50 30q18-12 34-4v44q-18-4-34 6z">
          <animate
            attributeName="d"
            dur="1s"
            repeatCount="indefinite"
            values="M50 30q18-12 34-4v44q-18-4-34 6z;M50 30q2-18 3-16v44q-1 4-3 18z;M50 30q-18-12-34-4v44q18-4 34 6z"
          />
        </path>
      </g>
    </svg>
  );
}
