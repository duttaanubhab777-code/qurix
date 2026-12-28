import { OrbitSpinner, OmrSpinner, BookSpinner } from "./BrandAssets.jsx";

/**
 * Brand-kit loading spinner supporting "inline" (default button spinner),
 * "orbit", "omr" (answer bubbles), and "book" (page flip) variants.
 */
export default function Spinner({
  className = "h-4 w-4",
  label = "Loading",
  variant = "inline",
}) {
  if (variant === "orbit") {
    return <OrbitSpinner className={className} label={label} />;
  }
  if (variant === "omr") {
    return <OmrSpinner className={className} label={label} />;
  }
  if (variant === "book") {
    return <BookSpinner className={className} label={label} />;
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      role="status"
      aria-label={label}
      className={`animate-spin shrink-0 ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-25"
      />
      <path
        d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        className="opacity-95"
      />
    </svg>
  );
}
