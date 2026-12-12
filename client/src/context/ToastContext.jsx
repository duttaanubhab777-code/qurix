import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CloseIcon,
  InfoIcon,
} from "../components/ui/Icons.jsx";

const ToastContext = createContext(null);
const MAX_VISIBLE_TOASTS = 3;
let toastSeq = 0;

const TONE_STYLES = {
  success: {
    box: "border-success/30 bg-surface text-fg",
    accent: "bg-success",
    icon: CheckCircleIcon,
    iconColor: "text-success",
  },
  error: {
    box: "border-danger/35 bg-surface text-fg",
    accent: "bg-danger",
    icon: AlertTriangleIcon,
    iconColor: "text-danger",
  },
  warning: {
    box: "border-warning/35 bg-surface text-fg",
    accent: "bg-warning",
    icon: AlertTriangleIcon,
    iconColor: "text-warning",
  },
  info: {
    box: "border-info/35 bg-surface text-fg",
    accent: "bg-info",
    icon: InfoIcon,
    iconColor: "text-info",
  },
};

function ToastItem({ toast, onDismiss }) {
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef(null);
  const tone = TONE_STYLES[toast.type] || TONE_STYLES.info;
  const Icon = tone.icon;

  const onPointerDown = (e) => {
    startXRef.current = e.clientX;
  };
  const onPointerMove = (e) => {
    if (startXRef.current === null) return;
    setDragX(e.clientX - startXRef.current);
  };
  const onPointerUp = () => {
    if (startXRef.current === null) return;
    if (Math.abs(dragX) > 72) {
      onDismiss(toast.id);
    } else {
      setDragX(0);
    }
    startXRef.current = null;
  };

  return (
    <div
      role="status"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        transform: dragX ? `translate3d(${dragX}px, 0, 0)` : undefined,
        opacity: dragX ? Math.max(0.25, 1 - Math.abs(dragX) / 160) : undefined,
        "--toast-dur": `${toast.duration}ms`,
      }}
      className={`animate-modal-pop pointer-events-auto relative overflow-hidden rounded-2xl border shadow-lg ${tone.box}`}
    >
      <div className="flex items-start gap-2.5 px-4 py-3 text-sm font-semibold">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${tone.iconColor}`} />
        <p className="min-w-0 flex-1 leading-snug">{toast.text}</p>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-fg"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>
      {toast.duration > 0 && (
        <div
          aria-hidden="true"
          className={`animate-toast-bar h-0.5 w-full ${tone.accent} opacity-75`}
        />
      )}
    </div>
  );
}

/**
 * Global ToastProvider (§6.2 / §8.2):
 * - Queue capped at 3 visible toasts
 * - Stable per-toast timers (new toasts never reset existing toast timers)
 * - Swipe-to-dismiss + progress line + aria-live="polite"
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    ({ type = "info", text = "", duration = 4500 } = {}) => {
      if (!text) return null;
      const id = `toast-${++toastSeq}`;
      const item = { id, type, text, duration };

      setToasts((prev) => {
        const next = [...prev, item];
        if (next.length > MAX_VISIBLE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
          for (const old of evicted) {
            const oldTimer = timersRef.current.get(old.id);
            if (oldTimer) {
              clearTimeout(oldTimer);
              timersRef.current.delete(old.id);
            }
          }
          return next.slice(-MAX_VISIBLE_TOASTS);
        }
        return next;
      });

      if (duration > 0) {
        const timerId = setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
        timersRef.current.set(id, timerId);
      }

      return id;
    },
    []
  );

  // Clear all timers on unmount
  useEffect(() => {
    const map = timersRef.current;
    return () => {
      for (const timer of map.values()) clearTimeout(timer);
      map.clear();
    };
  }, []);

  const api = useMemo(
    () => ({
      push,
      dismiss,
      success: (text, duration) => push({ type: "success", text, duration }),
      error: (text, duration) => push({ type: "error", text, duration }),
      warning: (text, duration) => push({ type: "warning", text, duration }),
      info: (text, duration) => push({ type: "info", text, duration }),
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {typeof document !== "undefined" &&
        toasts.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            aria-atomic="false"
            className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[10000] flex flex-col gap-2 sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-20 sm:w-full sm:max-w-md"
          >
            {toasts.map((t) => (
              <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
            ))}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      push: () => null,
      dismiss: () => {},
      success: () => null,
      error: () => null,
      warning: () => null,
      info: () => null,
    };
  }
  return ctx;
};
