import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons.jsx";

/**
 * Full-width responsive diagram renderer with tap-to-zoom lightbox.
 * Never crushes tall portrait solution pages into tiny unreadable thumbnails.
 */
export default function DiagramImage({
  src,
  alt = "Diagram",
  variant = "full", // "full" (question/solution/passage) | "option"
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!src) return null;

  const isOption = variant === "option";

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setScale(1);
          setOpen(true);
        }}
        title="Tap to zoom full screen"
        className={`group relative block overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-left transition-all hover:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${
          isOption ? "w-full max-w-sm" : "w-full max-w-2xl"
        } ${className}`}
      >
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="block h-auto w-full object-contain"
        />
        <span className="pointer-events-none absolute bottom-2 right-2 rounded-full bg-slate-900/70 px-2.5 py-0.5 text-[10px] font-bold text-white opacity-85 backdrop-blur-xs transition-opacity group-hover:opacity-100">
          Tap to zoom
        </span>
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            className="fixed inset-0 z-[10000] flex flex-col bg-slate-950/92 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            {/* Top Zoom Controls */}
            <div
              className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="truncate text-xs font-bold text-slate-200 sm:text-sm">{alt}</p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.25).toFixed(2))))}
                  className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold hover:bg-white/25 active:scale-95"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => setScale(1)}
                  className="rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-bold hover:bg-white/25"
                >
                  {Math.round(scale * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setScale((s) => Math.min(3, Number((s + 0.25).toFixed(2))))}
                  className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold hover:bg-white/25 active:scale-95"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close image preview"
                  className="ml-1 flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 text-white hover:bg-white/30 active:scale-95"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Full-Size Image Canvas */}
            <div
              className="flex-1 overflow-auto p-3 sm:p-6"
              onClick={() => setOpen(false)}
            >
              <div className="flex min-h-full items-start justify-center sm:items-center">
                <img
                  src={src}
                  alt={alt}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width: `${scale * 100}%`,
                    maxWidth: scale <= 1 ? "960px" : "none",
                  }}
                  className="h-auto rounded-2xl bg-white shadow-2xl transition-[width] duration-150"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
