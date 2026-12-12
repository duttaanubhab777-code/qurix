import Spinner from "./Spinner.jsx";

const VARIANTS = {
  navy:
    "bg-gradient-to-b from-[#16296b] to-[#0B1A4A] text-white shadow-sm hover:from-[#1d3585] hover:to-[#10245f] focus-visible:ring-blue-300",
  primary:
    "bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-sm hover:from-blue-500 hover:to-blue-700 focus-visible:ring-blue-300",
  success:
    "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-sm hover:from-emerald-500 hover:to-emerald-700 focus-visible:ring-emerald-300",
  warn:
    "border border-amber-300/90 bg-gradient-to-b from-amber-50 to-amber-100/80 text-amber-950 shadow-2xs hover:border-amber-400 hover:from-amber-100 hover:to-amber-200/70 focus-visible:ring-amber-200",
  danger:
    "border border-red-200 bg-red-50 text-red-700 hover:border-red-300 hover:bg-red-100 focus-visible:ring-red-200",
  outline:
    "border border-slate-300 bg-white text-slate-700 shadow-2xs hover:border-slate-400 hover:bg-slate-50 focus-visible:ring-slate-200",
  soft:
    "border border-blue-200/80 bg-blue-50/80 text-blue-700 hover:border-blue-300 hover:bg-blue-100/80 focus-visible:ring-blue-200",
  ghost:
    "bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-200",
};

const SIZES = {
  xs: "rounded-xl px-2.5 py-1.5 text-xs gap-1.5",
  sm: "rounded-xl px-3.5 py-2 text-xs gap-1.5",
  md: "rounded-2xl px-4 py-2.5 text-sm gap-2",
  lg: "rounded-2xl px-5 py-3 text-sm sm:text-[15px] gap-2",
};

/**
 * Tactile, accessible button with built-in circular spinner state.
 */
export default function Button({
  type = "button",
  variant = "primary",
  size = "md",
  icon: Icon = null,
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
      className={`inline-flex items-center justify-center font-bold tracking-[-0.01em] transition-all duration-150 select-none active:scale-[0.97] focus-visible:outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-55 ${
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
          <span>{children}</span>
        </>
      )}
    </button>
  );
}
