import Spinner from "./Spinner.jsx";

const VARIANTS = {
  navy:
    "bg-brand text-white dark:text-[#081024] shadow-xs hover:opacity-92 focus-visible:ring-primary/40",
  primary:
    "bg-primary text-primary-fg shadow-xs hover:opacity-92 focus-visible:ring-primary/40",
  success:
    "bg-success text-white dark:text-[#081024] shadow-xs hover:opacity-92 focus-visible:ring-success/40",
  warn:
    "border border-warning/35 bg-warning/12 text-warning shadow-2xs hover:bg-warning/18 focus-visible:ring-warning/35",
  danger:
    "border border-danger/35 bg-danger/10 text-danger hover:bg-danger/16 focus-visible:ring-danger/35",
  outline:
    "border border-line-strong bg-surface text-fg shadow-2xs hover:bg-surface-2 focus-visible:ring-primary/30",
  secondary:
    "border border-line-strong bg-surface text-fg shadow-2xs hover:bg-surface-2 focus-visible:ring-primary/30",
  soft:
    "border border-primary/25 bg-primary/10 text-primary hover:bg-primary/16 focus-visible:ring-primary/30",
  ghost:
    "bg-transparent text-muted hover:bg-surface-2 hover:text-fg focus-visible:ring-primary/30",
};

const SIZES = {
  xs: "rounded-xl px-2.5 py-1.5 text-xs gap-1.5 min-h-[34px]",
  sm: "rounded-xl px-3.5 py-2 text-xs gap-1.5 min-h-[38px]",
  md: "rounded-2xl px-4 py-2.5 text-sm gap-2 min-h-[44px]",
  lg: "rounded-2xl px-5 py-3 text-sm sm:text-[15px] gap-2 min-h-[48px]",
};

/**
 * Token-based tactile button with built-in round spinner crossfade (§6.2).
 */
export default function Button({
  type = "button",
  variant = "primary",
  size = "md",
  icon: Icon = null,
  leftIcon = null,
  rightIcon = null,
  loading = false,
  loadingText = "",
  disabled = false,
  className = "",
  children,
  ...rest
}) {
  const isDisabled = disabled || loading;
  const spinnerSize = size === "xs" || size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center font-bold tracking-[-0.01em] transition-[transform,opacity,background-color,border-color,color] duration-150 select-none active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-55 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...rest}
    >
      {loading ? (
        <>
          <Spinner className={spinnerSize} />
          <span>{loadingText || children}</span>
        </>
      ) : (
        <>
          {Icon && <Icon className={`${spinnerSize} shrink-0`} />}
          {leftIcon && <span className="shrink-0">{leftIcon}</span>}
          <span>{children}</span>
          {rightIcon && <span className="shrink-0">{rightIcon}</span>}
        </>
      )}
    </button>
  );
}

const ICON_SIZES = {
  sm: "h-9 w-9 rounded-xl",
  md: "h-10 w-10 rounded-xl",
  lg: "h-11 w-11 rounded-2xl",
};

export function IconButton({
  type = "button",
  variant = "ghost",
  size = "md",
  label,
  className = "",
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center transition-[transform,opacity,background-color,color] duration-150 select-none active:scale-95 focus-visible:outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-50 ${
        VARIANTS[variant] || VARIANTS.ghost
      } ${ICON_SIZES[size] || ICON_SIZES.md} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
