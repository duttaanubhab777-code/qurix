import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AlertTriangleIcon, CheckCircleIcon, CloseIcon } from "./Icons.jsx";

/**
 * Compatibility Toast banner (token-based, stable timer via ref).
 * New code can also call useToast() from ToastContext for queued multi-toasts.
 */
export default function Toast({ type = "success", text = "", onClose, duration = 4500 }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!text) return undefined;
    const id = setTimeout(() => onCloseRef.current?.(), duration);
    return () => clearTimeout(id);
  }, [text, type, duration]);

  if (!text || typeof document === "undefined") return null;

  const isError = type === "error";

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[10000] flex justify-center sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-20"
    >
      <div
        className={`animate-modal-pop pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl border bg-surface px-4 py-3 text-sm font-semibold text-fg shadow-xl ${
          isError ? "border-danger/40" : "border-success/40"
        }`}
      >
        {isError ? (
          <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        ) : (
          <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-success" />
        )}
        <p className="min-w-0 flex-1 leading-snug">{text}</p>
        <button
          type="button"
          onClick={() => onCloseRef.current?.()}
          aria-label="Dismiss notification"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    </div>,
    document.body
  );
}
