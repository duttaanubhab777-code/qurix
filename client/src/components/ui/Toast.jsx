import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AlertTriangleIcon, CheckCircleIcon, CloseIcon } from "./Icons.jsx";

/**
 * Floating auto-dismiss toast banner rendered via Portal above all navbars and modals.
 */
export default function Toast({ type = "success", text = "", onClose, duration = 4500 }) {
  useEffect(() => {
    if (!text) return undefined;
    const id = setTimeout(() => onClose?.(), duration);
    return () => clearTimeout(id);
  }, [text, type, duration, onClose]);

  if (!text || typeof document === "undefined") return null;

  const isError = type === "error";

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[10000] flex justify-center sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-20"
    >
      <div
        className={`animate-modal-pop pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xl backdrop-blur-md ${
          isError
            ? "border-red-200 bg-red-50/95 text-red-800"
            : "border-emerald-200 bg-emerald-50/95 text-emerald-900"
        }`}
      >
        {isError ? (
          <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
        ) : (
          <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
        )}
        <p className="min-w-0 flex-1 leading-snug">{text}</p>
        <button
          type="button"
          onClick={() => onClose?.()}
          aria-label="Dismiss notification"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-current/70 transition-colors hover:bg-black/5 hover:text-current"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
    </div>,
    document.body
  );
}
