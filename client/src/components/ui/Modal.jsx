import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons.jsx";
import { lockScroll, unlockScroll } from "./scrollLock.js";

const TONE_BADGE = {
  navy: "bg-primary/12 text-brand ring-1 ring-primary/20",
  green: "bg-success/12 text-success ring-1 ring-success/25",
  amber: "bg-warning/14 text-warning ring-1 ring-warning/25",
  red: "bg-danger/12 text-danger ring-1 ring-danger/25",
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Centered Viewport-Anchored Modal (§6.2 / D4):
 * - Focus trap + focus restore on close
 * - Reference-counted scroll lock (safe with stacked modals/sheets)
 * - ESC to close, aria-labelledby, token-based dark/light theme, no heavy backdrop-blur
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
  const titleId = useId();
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockScroll();

    // Move initial focus inside dialog
    const dialogNode = dialogRef.current;
    if (dialogNode) {
      const focusables = dialogNode.querySelectorAll(FOCUSABLE_SELECTOR);
      const target = focusables[0] || dialogNode;
      if (typeof target.focus === "function") {
        target.focus();
      }
    }

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose?.();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      unlockScroll();
      if (previousFocusRef.current && previousFocusRef.current.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      className="animate-backdrop-in fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-4"
      onClick={() => onClose?.()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`animate-modal-pop flex max-h-[85dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-3xl border border-line bg-surface text-fg shadow-2xl outline-none`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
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
              <h3
                id={titleId}
                className="truncate text-base font-extrabold text-brand sm:text-lg"
              >
                {title}
              </h3>
              {subtitle && (
                <p className="truncate text-xs font-medium text-muted">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close popup"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted transition-colors hover:bg-surface-3 hover:text-fg active:scale-95"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/70 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
