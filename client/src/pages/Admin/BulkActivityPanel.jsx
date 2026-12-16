import { useEffect, useState } from "react";
import { CheckCircleIcon, AlertTriangleIcon } from "../../components/ui/Icons.jsx";

/**
 * Animated background-activity panel for Bulk Import (OCR extraction & batch save)
 * and Code Pack Upload, replacing bare spinners with live step-by-step progress.
 */
export default function BulkActivityPanel({
  title = "Working in background...",
  subtitle = "",
  steps = [],
  activeStepIndex = 0,
  autoCycleMs = 0,
  percent = null,
  statsText = "",
  recentLogs = [],
}) {
  const [cycledIndex, setCycledIndex] = useState(activeStepIndex);

  useEffect(() => {
    setCycledIndex(activeStepIndex);
  }, [activeStepIndex]);

  useEffect(() => {
    if (!autoCycleMs || steps.length <= 1) return undefined;
    const timer = setInterval(() => {
      setCycledIndex((prev) => (prev < steps.length - 1 ? prev + 1 : prev));
    }, autoCycleMs);
    return () => clearInterval(timer);
  }, [autoCycleMs, steps.length]);

  const currentIdx = autoCycleMs ? cycledIndex : activeStepIndex;

  return (
    <div
      data-testid="bulk-activity-panel"
      className="w-full rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/70 p-4 text-left shadow-xs space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-blue-600" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-[#0B1A4A]">{title}</p>
            {subtitle && <p className="truncate text-xs text-slate-600">{subtitle}</p>}
          </div>
        </div>
        {percent !== null && (
          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-800">
            {Math.min(100, Math.max(0, Math.round(percent)))}%
          </span>
        )}
      </div>

      {percent !== null && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-blue-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500 transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(4, Math.round(percent)))}%` }}
          />
        </div>
      )}

      {steps.length > 0 && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {steps.map((label, idx) => {
            const isDone = idx < currentIdx;
            const isActive = idx === currentIdx;
            return (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all duration-300 ${
                  isActive
                    ? "border-blue-300 bg-white text-blue-900 shadow-2xs"
                    : isDone
                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-800"
                      : "border-slate-200/70 bg-white/50 text-slate-400"
                }`}
              >
                {isDone ? (
                  <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : isActive ? (
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-blue-600" />
                ) : (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                )}
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      )}

      {recentLogs.length > 0 && (
        <div className="space-y-1 rounded-xl border border-slate-200/80 bg-white/80 p-2.5">
          {recentLogs.slice(-3).map((log, i) => (
            <div key={`${log.text}-${i}`} className="flex items-center gap-2 text-[11px]">
              {log.status === "error" ? (
                <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0 text-rose-600" />
              ) : log.status === "done" ? (
                <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-blue-600" />
              )}
              <span
                className={`truncate font-medium ${
                  log.status === "error"
                    ? "text-rose-700"
                    : log.status === "done"
                      ? "text-slate-600"
                      : "font-semibold text-[#0B1A4A]"
                }`}
              >
                {log.text}
              </span>
            </div>
          ))}
        </div>
      )}

      {statsText && <p className="text-[11px] font-semibold text-slate-500">{statsText}</p>}
    </div>
  );
}
