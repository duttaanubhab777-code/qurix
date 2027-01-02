import { useMemo, useState } from "react";
import {
  ChevronDownIcon,
  CheckIcon,
  SearchIcon,
  PlusIcon,
} from "./Icons.jsx";
import Spinner from "./Spinner.jsx";
import Sheet from "./Sheet.jsx";

const VIRTUAL_WINDOW_LIMIT = 60;

/**
 * Token-based Select -> Sheet (§6.2):
 * Bottom sheet on mobile, centered modal on desktop, searchable,
 * windowed rendering when > 60 items, 100% compatible with existing PopupSelect props.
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
  const [showAll, setShowAll] = useState(false);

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
        String(opt.label || "").toLowerCase().includes(q) ||
        (opt.sublabel && String(opt.sublabel).toLowerCase().includes(q))
    );
  }, [options, query]);

  const visibleOptions =
    !showAll && filteredOptions.length > VIRTUAL_WINDOW_LIMIT
      ? filteredOptions.slice(0, VIRTUAL_WINDOW_LIMIT)
      : filteredOptions;

  const handleSelect = (val) => {
    onChange(val);
    setOpen(false);
    setQuery("");
    setShowAll(false);
  };

  const isDisabled = disabled || loading;

  return (
    <div className={`min-w-0 ${className}`}>
      {label && (
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted">
          {label}
        </label>
      )}
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => !isDisabled && setOpen(true)}
        className={`flex min-h-[46px] w-full min-w-0 items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-left text-[15px] font-medium transition-[transform,border-color,background-color] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/25 ${
          isDisabled
            ? "cursor-not-allowed border-line bg-surface-2 text-subtle"
            : "border-line-strong bg-surface text-fg shadow-2xs hover:border-primary"
        }`}
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            selectedOption ? "font-semibold text-fg" : "text-subtle"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        {loading ? (
          <Spinner className="h-4 w-4 text-primary" />
        ) : (
          <ChevronDownIcon className="h-5 w-5 shrink-0 text-muted" />
        )}
      </button>

      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
          setQuery("");
          setShowAll(false);
        }}
        title={label || placeholder}
        subtitle="Tap an option to select"
        footer={
          onAddNew ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddNew();
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/50 bg-primary/10 py-3 text-sm font-bold text-primary transition-colors hover:bg-primary/15 active:scale-[0.98]"
            >
              <PlusIcon className="h-4 w-4" />
              <span>{addNewLabel || "Add New"}</span>
            </button>
          ) : null
        }
      >
        {showSearch && (
          <div className="mb-3">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowAll(false);
                }}
                placeholder="Search..."
                className="w-full rounded-xl border border-line bg-surface-2 py-2.5 pl-10 pr-3 text-sm text-fg placeholder:text-subtle outline-none focus:border-primary focus:bg-surface"
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          {visibleOptions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">{emptyMessage}</p>
          ) : (
            visibleOptions.map((opt) => {
              const isActive = String(opt.value) === String(value);
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  className={`cv-auto flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors active:scale-[0.98] ${
                    isActive
                      ? "bg-primary/12 font-bold text-brand ring-1 ring-primary/30"
                      : "font-medium text-fg hover:bg-surface-2"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-[15px]">{opt.label}</p>
                    {opt.sublabel && (
                      <p className="truncate text-xs font-normal text-muted">
                        {opt.sublabel}
                      </p>
                    )}
                  </div>
                  {isActive && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-fg">
                      <CheckIcon className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              );
            })
          )}

          {!showAll && filteredOptions.length > VIRTUAL_WINDOW_LIMIT && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-2 w-full rounded-xl border border-line bg-surface-2 py-2 text-xs font-bold text-primary hover:bg-surface-3"
            >
              Show all {filteredOptions.length} options
            </button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
