import { ChevronDownIcon } from "../../components/ui/Icons.jsx";

export const labelCls =
  "mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600";

export const inputCls =
  "w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100";

const STEP_TONES = {
  navy: "bg-gradient-to-b from-[#16296b] to-[#0B1A4A] text-white",
  green: "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white",
  blue: "bg-gradient-to-b from-blue-500 to-blue-600 text-white",
  amber: "bg-gradient-to-b from-amber-500 to-amber-600 text-white",
};

export function SectionCard({
  step,
  title,
  subtitle = "",
  tone = "navy",
  right = null,
  children,
}) {
  return (
    <section className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-3">
          {step !== undefined && step !== null && (
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold shadow-xs ${
                STEP_TONES[tone] || STEP_TONES.navy
              }`}
            >
              {step}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#0B1A4A] sm:text-lg">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
          </div>
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function Field({ label, hint = "", className = "", children }) {
  return (
    <div className={className}>
      {label && <label className={labelCls}>{label}</label>}
      {children}
      {hint && <p className="mt-1 text-[11px] font-medium text-slate-500">{hint}</p>}
    </div>
  );
}

export function Chip({
  active = false,
  onClick,
  activeClass = "border-[#0B1A4A] bg-[#0B1A4A] text-white shadow-sm",
  className = "",
  children,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all active:scale-[0.96] ${
        active
          ? activeClass
          : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50/60"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Collapsible({
  open,
  onToggle,
  title,
  subtitle = "",
  badge = null,
  children,
}) {
  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/80 sm:px-6 sm:py-4"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#0B1A4A] sm:text-base">{title}</h3>
            {badge}
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        >
          <ChevronDownIcon className="h-4 w-4" />
        </span>
      </button>
      {open && (
        <div className="space-y-4 border-t border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
      )}
    </section>
  );
}
