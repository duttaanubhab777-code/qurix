import { useEffect } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons.jsx";

const TONE_BADGE = {
  navy: "bg-blue-50 text-[#0B1A4A] ring-1 ring-blue-100",
  green: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
  amber: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",
  red: "bg-red-50 text-red-700 ring-1 ring-red-200/80",
};

/**
 * Responsive Viewport-Anchored Popup Modal (Portal into document.body so it never scrolls off-screen on mobile).
 */
export default function Modal({
  open,
  onClose,
  title,
  subtitle = "",
  icon: Icon = null,
  tone = "navy",
  maxWidth = "max-w-md",
  footer = null,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={() => onClose?.()}
    >
      <div
        className={`animate-modal-pop flex max-h-[88dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-3xl border border-slate-200/90 bg-white shadow-2xl sm:rounded-3xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag indicator */}
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {Icon && (
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  TONE_BADGE[tone] || TONE_BADGE.navy
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-base font-extrabold text-[#0B1A4A] sm:text-lg">
                {title}
              </h3>
              {subtitle && (
                <p className="truncate text-xs font-medium text-slate-500">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close popup"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 active:scale-95"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
