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
 * - Keeps onClose in a ref so parent re-renders while typing never steal focus or dismiss mobile keyboards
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
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockScroll();

    // Focus the dialog container without stealing focus from inputs on re-renders
    const dialogNode = dialogRef.current;
    if (dialogNode && typeof dialogNode.focus === "function") {
      dialogNode.focus({ preventScroll: true });
    }

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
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
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      className="animate-backdrop-in fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-4"
      onClick={() => onCloseRef.current?.()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`animate-modal-in flex max-h-[90dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-3xl border border-line bg-surface text-fg shadow-2xl outline-none`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {Icon && (
              <span
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  TONE_BADGE[tone] || TONE_BADGE.navy
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <h3 id={titleId} className="text-base font-extrabold leading-snug text-brand">
                {title}
              </h3>
              {subtitle && (
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current?.()}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted transition-colors hover:bg-surface-3 hover:text-fg active:scale-95"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-surface-2/70 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
