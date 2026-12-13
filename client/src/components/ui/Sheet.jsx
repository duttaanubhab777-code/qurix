import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons.jsx";
import { lockScroll, unlockScroll } from "./scrollLock.js";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Responsive Bottom Sheet on mobile, centered modal on desktop (§6.2 / §6.3):
 * - Drag-to-dismiss handle on mobile using pointer events + transform
 * - Focus trap + focus restore + reference-counted scroll lock + aria-labelledby
 * - Keeps onClose in a ref so parent re-renders while typing never steal focus or dismiss mobile keyboards
 */
export default function Sheet({
  open,
  onClose,
  title,
  subtitle = "",
  maxWidth = "sm:max-w-md",
  footer = null,
  children,
}) {
  const titleId = useId();
  const sheetRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const startYRef = useRef(null);
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;

    setDragY(0);
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockScroll();

    const node = sheetRef.current;
    if (node && typeof node.focus === "function") {
      node.focus({ preventScroll: true });
    }

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll(FOCUSABLE_SELECTOR)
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

  const onHandlePointerDown = (e) => {
    startYRef.current = e.clientY;
  };
  const onHandlePointerMove = (e) => {
    if (startYRef.current === null) return;
    const delta = Math.max(0, e.clientY - startYRef.current);
    setDragY(delta);
  };
  const onHandlePointerUp = () => {
    if (startYRef.current === null) return;
    if (dragY > 88) {
      onCloseRef.current?.();
    } else {
      setDragY(0);
    }
    startYRef.current = null;
  };

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      className="animate-backdrop-in fixed inset-0 z-[9999] flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
      onClick={() => onCloseRef.current?.()}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        style={
          dragY > 0
            ? { transform: `translate3d(0, ${dragY}px, 0)` }
            : undefined
        }
        className={`animate-sheet-in safe-bottom flex max-h-[86dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-3xl border border-line bg-surface text-fg shadow-2xl outline-none sm:rounded-3xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerUp}
          className="flex cursor-grab touch-none justify-center pt-2.5 pb-1 sm:hidden"
        >
          <span className="h-1.5 w-11 rounded-full bg-line-strong" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div className="min-w-0">
            <h3 id={titleId} className="truncate text-base font-extrabold text-brand">
              {title}
            </h3>
            {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => onCloseRef.current?.()}
            aria-label="Close sheet"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted transition-colors hover:bg-surface-3 hover:text-fg active:scale-95"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="border-t border-line bg-surface-2/70 px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
