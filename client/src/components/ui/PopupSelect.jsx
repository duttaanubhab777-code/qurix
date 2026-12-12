import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronDownIcon,
  CloseIcon,
  CheckIcon,
  SearchIcon,
  PlusIcon,
} from "./Icons.jsx";
import Spinner from "./Spinner.jsx";

/**
 * Custom Viewport-Anchored Popup / Bottom-Sheet Selector replacing all native <select> elements.
 * Uses React Portal into document.body so it always opens centered/anchored on mobile screens.
 */
export default function PopupSelect({
  label,
  value,
  onChange,
  options = [],
  placeholder = "Select an option",
  disabled = false,
  loading = false,
  searchable = false,
  addNewLabel = "",
  onAddNew = null,
  emptyMessage = "No matching options found.",
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)),
    [options, value]
  );

  const showSearch = searchable || options.length > 6;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
    setQuery("");
  };

  const isDisabled = disabled || loading;

  const popupSheet =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={label || placeholder}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
          >
            <div
              className="animate-modal-pop flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:max-w-md sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile grab bar */}
              <div className="flex justify-center pt-2.5 sm:hidden">
                <span className="h-1 w-10 rounded-full bg-slate-200" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div>
                  <h3 className="text-base font-extrabold text-[#0B1A4A]">
                    {label || placeholder}
                  </h3>
                  <p className="text-xs text-slate-500">Tap an option to select</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close selector"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 active:scale-95"
                >
                  <CloseIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Search */}
              {showSearch && (
                <div className="border-b border-slate-100 px-4 py-3">
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Options List */}
              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-3">
                {filteredOptions.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    {emptyMessage}
                  </p>
                ) : (
                  filteredOptions.map((opt) => {
                    const isActive = String(opt.value) === String(value);
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => handleSelect(opt.value)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-all active:scale-[0.98] ${
                          isActive
                            ? "bg-blue-50 font-bold text-[#0B1A4A] ring-1 ring-blue-200"
                            : "font-medium text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[15px]">{opt.label}</p>
                          {opt.sublabel && (
                            <p className="truncate text-xs font-normal text-slate-500">
                              {opt.sublabel}
                            </p>
                          )}
                        </div>
                        {isActive && (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white">
                            <CheckIcon className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Optional Inline "+ Add New" Action */}
              {onAddNew && (
                <div className="border-t border-slate-100 bg-slate-50/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onAddNew();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-blue-400 bg-blue-50/80 py-3 text-sm font-bold text-blue-700 transition-all hover:bg-blue-100 active:scale-[0.98]"
                  >
                    <PlusIcon className="h-4 w-4" />
                    <span>{addNewLabel || "Add New"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={className}>
      {label && (
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
          {label}
        </label>
      )}
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => !isDisabled && setOpen(true)}
        className={`flex w-full items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-[15px] font-medium transition-all active:scale-[0.99] ${
          isDisabled
            ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400"
            : "border-slate-300 bg-white text-slate-900 shadow-2xs hover:border-blue-400 focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
        }`}
      >
        <span className={`truncate ${selectedOption ? "font-semibold text-slate-900" : "text-slate-400"}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        {loading ? (
          <Spinner className="h-4 w-4 text-blue-600" />
        ) : (
          <ChevronDownIcon className="h-5 w-5 shrink-0 text-slate-400" />
        )}
      </button>

      {popupSheet}
    </div>
  );
}
