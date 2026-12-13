import { isValidElement, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTheme } from "../../context/ThemeContext.jsx";
import Button from "./Button.jsx";
import Modal from "./Modal.jsx";
import {
  AlertTriangleIcon,
  MonitorIcon,
  MoonIcon,
  RefreshIcon,
  SunIcon,
} from "./Icons.jsx";

/* ── Card ────────────────────────────────────────────────────────────────── */
export function Card({ className = "", padded = true, children, ...rest }) {
  return (
    <div
      className={`rounded-3xl border border-line bg-surface text-fg shadow-[var(--shadow-1)] ${
        padded ? "p-5 sm:p-6" : ""
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ── Badge / Chip ────────────────────────────────────────────────────────── */
const BADGE_TONES = {
  neutral: "bg-surface-2 text-muted border-line",
  brand: "bg-primary/12 text-brand border-primary/20",
  primary: "bg-primary/12 text-primary border-primary/25",
  success: "bg-success/12 text-success border-success/25",
  warning: "bg-warning/14 text-warning border-warning/25",
  danger: "bg-danger/12 text-danger border-danger/25",
  info: "bg-info/12 text-info border-info/25",
};

export function Badge({ tone = "neutral", className = "", children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
        BADGE_TONES[tone] || BADGE_TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

export const Chip = Badge;

/* ── Field / Input / Textarea ────────────────────────────────────────────── */
export function Field({ label, hint = "", error = "", htmlFor, className = "", children }) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="mb-1.5 block text-xs font-bold tracking-wide text-muted"
        >
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs font-semibold text-danger animate-shake">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-subtle">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className = "", hasError = false, ...rest }) {
  return (
    <input
      className={`w-full rounded-2xl border bg-surface px-4 py-3 text-[15px] text-fg placeholder:text-subtle outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary/25 ${
        hasError ? "border-danger" : "border-line-strong"
      } ${className}`}
      {...rest}
    />
  );
}

export function Textarea({ className = "", hasError = false, ...rest }) {
  return (
    <textarea
      className={`w-full rounded-2xl border bg-surface px-4 py-3 text-[15px] text-fg placeholder:text-subtle outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary/25 ${
        hasError ? "border-danger" : "border-line-strong"
      } ${className}`}
      {...rest}
    />
  );
}

/* ── Switch ──────────────────────────────────────────────────────────────── */
export function Switch({ checked, onChange, label, description = "", disabled = false }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <label htmlFor={id} className="block text-sm font-semibold text-fg cursor-pointer">
              {label}
            </label>
          )}
          {description && <p className="text-xs text-muted">{description}</p>}
        </div>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/35 disabled:opacity-50 ${
          checked ? "bg-primary" : "bg-surface-3"
        }`}
      >
        <span
          className={`inline-block h-6 w-6 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

/* ── Checkbox / Radio ────────────────────────────────────────────────────── */
export function Checkbox({ checked, onChange, label, disabled = false, className = "" }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={`inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg ${
        disabled ? "opacity-55 cursor-not-allowed" : ""
      } ${className}`}
    >
      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        className="h-4.5 w-4.5 rounded border-line-strong accent-primary"
      />
      {label && <span>{label}</span>}
    </label>
  );
}

export function Radio({ checked, onChange, name, value, label, disabled = false, className = "" }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={`inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-fg ${
        disabled ? "opacity-55 cursor-not-allowed" : ""
      } ${className}`}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={() => onChange?.(value)}
        className="h-4.5 w-4.5 border-line-strong accent-primary"
      />
      {label && <span>{label}</span>}
    </label>
  );
}

/* ── Segmented & Tabs (sliding thumb via ResizeObserver + transform) ─────── */
export function Segmented({ options = [], value, onChange, className = "" }) {
  const containerRef = useRef(null);
  const btnRefs = useRef(new Map());
  const [thumb, setThumb] = useState({ x: 0, w: 0, ready: false });

  const measure = () => {
    const container = containerRef.current;
    const activeBtn = btnRefs.current.get(String(value));
    if (!container || !activeBtn) return;
    setThumb({
      x: activeBtn.offsetLeft,
      w: activeBtn.offsetWidth,
      ready: true,
    });
  };

  useLayoutEffect(measure, [value, options.length]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !containerRef.current) return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [value]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex rounded-2xl border border-line bg-surface-2 p-1 ${className}`}
    >
      {thumb.ready && thumb.w > 0 && (
        <span
          aria-hidden="true"
          style={{
            width: `${thumb.w}px`,
            transform: `translate3d(${thumb.x - 4}px, 0, 0)`,
          }}
          className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-xl bg-surface shadow-xs transition-transform duration-200"
        />
      )}
      {options.map((opt) => {
        const active = String(opt.value) === String(value);
        return (
          <button
            key={String(opt.value)}
            ref={(el) => {
              if (el) btnRefs.current.set(String(opt.value), el);
              else btnRefs.current.delete(String(opt.value));
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(opt.value)}
            className={`relative z-10 flex-1 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
              active ? "text-fg" : "text-muted hover:text-fg"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export const Tabs = Segmented;

/* ── Skeleton ────────────────────────────────────────────────────────────── */
export function Skeleton({ className = "h-4 w-full rounded-xl" }) {
  return <div aria-hidden="true" className={`qurix-skeleton ${className}`} />;
}

/* ── EmptyState & ErrorState ─────────────────────────────────────────────── */
export function EmptyState({
  icon: Icon = null,
  title = "Nothing here yet",
  description = "",
  action = null,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-10 text-center ${className}`}
    >
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">
          {isValidElement(Icon) ? Icon : <Icon className="h-6 w-6" />}
        </div>
      )}
      <h3 className="text-base font-bold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message = "",
  description = "",
  onRetry = null,
  className = "",
}) {
  const bodyText = description || message || "Could not load this section. Please try again.";
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-3xl border border-danger/30 bg-surface px-6 py-10 text-center ${className}`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-danger/12 text-danger">
        <AlertTriangleIcon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-bold text-fg">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
      {onRetry && (
        <div className="mt-4">
          <Button variant="primary" size="sm" icon={RefreshIcon} onClick={onRetry}>
            Try Again
          </Button>
        </div>
      )}
    </div>
  );
}

/* ── ProgressBar & ProgressRing ──────────────────────────────────────────── */
export function ProgressBar({ value = 0, max = 100, tone = "primary", className = "" }) {
  const pct = Math.max(0, Math.min(100, max > 0 ? (value / max) * 100 : 0));
  const fill =
    tone === "success"
      ? "bg-success"
      : tone === "warning"
        ? "bg-warning"
        : tone === "danger"
          ? "bg-danger"
          : "bg-primary";

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 w-full overflow-hidden rounded-full bg-surface-2 ${className}`}
    >
      <div
        style={{ transform: `scaleX(${pct / 100})` }}
        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${fill}`}
      />
    </div>
  );
}

export function ProgressRing({
  value = 0,
  size = 64,
  strokeWidth = 6,
  tone = "primary",
  label = "",
}) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  const strokeClass =
    tone === "success"
      ? "stroke-success"
      : tone === "warning"
        ? "stroke-warning"
        : tone === "danger"
          ? "stroke-danger"
          : "stroke-primary";

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-surface-2"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${strokeClass} transition-[stroke-dashoffset] duration-300`}
        />
      </svg>
      <span className="absolute text-xs font-extrabold text-fg">
        {label || `${Math.round(pct)}%`}
      </span>
    </div>
  );
}

/* ── Avatar ──────────────────────────────────────────────────────────────── */
export function Avatar({ src = null, name = "U", size = "md", ring = false, className = "" }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const initials = String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  const dims =
    size === "sm"
      ? "h-9 w-9 text-xs"
      : size === "lg"
        ? "h-14 w-14 text-lg"
        : size === "xl"
          ? "h-20 w-20 text-2xl"
          : "h-10 w-10 text-sm";

  const ringClass = ring
    ? "ring-2 ring-primary/35 ring-offset-2 ring-offset-surface qurix-avatar-ring"
    : "";

  if (src && !imgFailed) {
    return (
      <span
        className={`relative inline-flex shrink-0 overflow-hidden rounded-full bg-surface-2 ${dims} ${ringClass} ${className}`}
      >
        <img
          src={src}
          alt={name || "User avatar"}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-info/20 font-extrabold text-brand ${dims} ${ringClass} ${className}`}
    >
      {initials || "U"}
    </span>
  );
}

/* ── ConfirmDialog ───────────────────────────────────────────────────────── */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = "Confirm action",
  message = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "red",
  loading = false,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      tone={tone}
      icon={AlertTriangleIcon}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "red" ? "danger" : "primary"}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted leading-relaxed">{message}</p>
    </Modal>
  );
}

/* ── ThemeToggle (2-state: Light / Dark only — no Auto mode) ─────────────── */
export function ThemeToggle({ className = "" }) {
  const { resolvedTheme, isDark, cycleTheme } = useTheme();
  const Icon = isDark ? MoonIcon : SunIcon;
  const label = isDark
    ? "Dark mode active (tap to switch to Light)"
    : "Light mode active (tap to switch to Dark)";

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={label}
      title={label}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface-2 text-fg transition-[transform,background-color,color] duration-150 hover:bg-surface-3 active:scale-95 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${className}`}
    >
      <Icon className="h-4.5 w-4.5 animate-nav-pop" key={resolvedTheme} />
    </button>
  );
}

/* ── PasswordStrengthMeter (§6.5 Auth pages) ─────────────────────────────── */
export function evaluatePasswordStrength(password = "") {
  const val = String(password || "");
  if (!val) return { score: 0, label: "", tone: "primary" };
  let score = 0;
  if (val.length >= 8) score += 1;
  if (/[a-z]/.test(val) && /[A-Z]/.test(val)) score += 1;
  if (/\d/.test(val)) score += 1;
  if (/[^A-Za-z0-9]/.test(val) || val.length >= 12) score += 1;

  if (score <= 1) return { score: 25, label: "Weak", tone: "danger" };
  if (score === 2) return { score: 50, label: "Fair", tone: "warning" };
  if (score === 3) return { score: 75, label: "Good", tone: "primary" };
  return { score: 100, label: "Strong", tone: "success" };
}

export function PasswordStrengthMeter({ password = "" }) {
  if (!password) return null;
  const { score, label, tone } = evaluatePasswordStrength(password);
  const textTone =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning"
        : tone === "danger"
          ? "text-danger"
          : "text-primary";

  return (
    <div className="mt-2 space-y-1">
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="text-subtle">Password strength</span>
        <span className={textTone}>{label}</span>
      </div>
      <ProgressBar value={score} tone={tone} />
    </div>
  );
}
