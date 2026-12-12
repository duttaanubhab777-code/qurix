import { useEffect, useState } from "react";
import MathText from "../../components/common/MathText.jsx";
import Button from "../../components/ui/Button.jsx";
import {
  CheckIcon,
  CloseIcon,
  ImageIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
} from "../../components/ui/Icons.jsx";
import { Field, inputCls } from "./StudioParts.jsx";
import {
  NUMERIC_TYPES,
  OPTION_BASED_TYPES,
  OPTION_KEYS,
  SUBJECTIVE_TYPES,
  createAssertionReasonOptions,
} from "./questionForm.js";

/**
 * Step 3: Adaptive Answer Builder (MCQ/MSQ/A-R/Matrix, True/False, Numerical/Integer, Subjective).
 */
export default function AnswerSection({
  type,
  options,
  setOptions,
  correctOptions,
  setCorrectOptions,
  toggleCorrectKey,
  addOption,
  removeLastOption,
  openCropper,
  removeAsset,
  numericValue,
  setNumericValue,
  tolerance,
  setTolerance,
  rangeMin,
  setRangeMin,
  rangeMax,
  setRangeMax,
  unit,
  setUnit,
  allowDecimal,
  setAllowDecimal,
  decimalPlaces,
  setDecimalPlaces,
  allowNegative,
  setAllowNegative,
  subjectiveAnswer,
  setSubjectiveAnswer,
}) {
  const [numericMode, setNumericMode] = useState("");
  useEffect(() => {
    const hasR = Boolean(String(rangeMin ?? "").trim() || String(rangeMax ?? "").trim());
    const hasE = Boolean(String(numericValue ?? "").trim());
    if (hasE && !hasR) setNumericMode("exact");
    else if (hasR && !hasE) setNumericMode("range");
  }, [numericValue, rangeMin, rangeMax]);

  if (OPTION_BASED_TYPES.has(type)) {
    return (
      <div className="space-y-3.5">
        {type === "ASSERTION_REASON" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-900">
            <span className="font-semibold">
              Need standard Assertion &amp; Reason choices (A–D)?
            </span>
            <Button
              size="xs"
              variant="soft"
              icon={SparklesIcon}
              onClick={() => setOptions(createAssertionReasonOptions())}
            >
              Auto-fill Standard A–R
            </Button>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          {options.map((opt, idx) => {
            const isCorrect = correctOptions.includes(opt.key);
            return (
              <div
                key={opt.key}
                className={`min-w-0 space-y-2.5 rounded-2xl border p-3 transition-colors ${
                  isCorrect
                    ? "border-emerald-300 bg-emerald-50/55 ring-1 ring-emerald-200/60"
                    : "border-slate-200 bg-slate-50/50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCorrectKey(opt.key)}
                    aria-pressed={isCorrect}
                    aria-label={`Mark option ${opt.key} as correct`}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-extrabold transition-all active:scale-90 ${
                      isCorrect
                        ? "bg-emerald-600 text-white shadow-md"
                        : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                    }`}
                  >
                    {isCorrect ? <CheckIcon className="h-5 w-5" /> : opt.key}
                  </button>

                  <input
                    type="text"
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o))
                      )
                    }
                    placeholder={`Option ${opt.key} (auto-LaTeX: x^2, a/b)`}
                    className={`${inputCls} min-w-0 flex-1 !py-2.5`}
                  />

                  <label
                    title={`Add cropped image to Option ${opt.key}`}
                    className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-700 transition-all hover:bg-blue-100 active:scale-90"
                  >
                    <ImageIcon className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) openCropper(f, "option", idx);
                      }}
                    />
                  </label>
                </div>

                {opt.text.trim() && (
                  <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white px-3 py-2 text-sm text-slate-800">
                    <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Preview:
                    </span>
                    <MathText text={opt.text} />
                  </div>
                )}

                {opt.assets?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {opt.assets.map((a) => (
                      <div key={a.publicId} className="relative">
                        <img
                          src={a.secureUrl}
                          alt={a.altText}
                          className="h-20 max-w-full rounded-xl border border-slate-200 bg-white object-contain"
                        />
                        <button
                          type="button"
                          onClick={() => removeAsset("option", a.publicId, idx)}
                          aria-label={`Remove option ${opt.key} image`}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white shadow-sm"
                        >
                          <CloseIcon className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {options.length < OPTION_KEYS.length && (
            <Button size="sm" variant="outline" icon={PlusIcon} onClick={addOption}>
              Add Option {OPTION_KEYS[options.length]}
            </Button>
          )}
          {options.length > 2 && (
            <Button size="sm" variant="ghost" icon={TrashIcon} onClick={removeLastOption}>
              Remove {options[options.length - 1]?.key}
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (type === "TRUE_FALSE") {
    return (
      <div className="grid max-w-sm grid-cols-2 gap-3">
        {[
          { key: "A", label: "True" },
          { key: "B", label: "False" },
        ].map((opt) => {
          const active = correctOptions[0] === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setCorrectOptions([opt.key])}
              aria-pressed={active}
              className={`flex items-center justify-center gap-2 rounded-2xl border py-3.5 text-sm font-extrabold transition-all active:scale-[0.97] ${
                active
                  ? "border-emerald-600 bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-md"
                  : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50/40"
              }`}
            >
              {active && <CheckIcon className="h-4 w-4" />}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (NUMERIC_TYPES.has(type)) {
    const hasRangeFilled = Boolean(String(rangeMin ?? "").trim() || String(rangeMax ?? "").trim());
    const hasExactFilled = Boolean(String(numericValue ?? "").trim());
    const activeMode = numericMode || (hasRangeFilled && !hasExactFilled ? "range" : "exact");

    const switchMode = (mode) => {
      setNumericMode(mode);
      if (mode === "exact") {
        setRangeMin("");
        setRangeMax("");
      } else {
        setNumericValue("");
        setTolerance("");
      }
    };

    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        {/* Exact vs Range Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Numerical answer mode"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === "exact"}
              onClick={() => switchMode("exact")}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all ${
                activeMode === "exact"
                  ? "bg-[#0B1A4A] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {type === "INTEGER" ? "Exact Integer" : "Exact Value"}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === "range"}
              onClick={() => switchMode("range")}
              className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-all ${
                activeMode === "range"
                  ? "bg-[#0B1A4A] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Range (Min – Max)
            </button>
          </div>
          <span className="text-[11px] font-medium text-slate-500">
            {activeMode === "exact"
              ? "Single exact answer (optional ± tolerance)"
              : "Any student answer between Min and Max is marked correct"}
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {activeMode === "exact" ? (
            <>
              <Field label={type === "INTEGER" ? "Exact Integer *" : "Exact Value *"}>
                <input
                  type="number"
                  step={type === "INTEGER" ? "1" : "any"}
                  value={numericValue}
                  onChange={(e) => setNumericValue(e.target.value)}
                  placeholder={type === "INTEGER" ? "e.g. 5" : "e.g. 13.6"}
                  className={inputCls}
                />
              </Field>
              <Field label="Tolerance (± Opt)">
                <input
                  type="number"
                  step="any"
                  min={0}
                  value={tolerance}
                  onChange={(e) => setTolerance(e.target.value)}
                  placeholder="e.g. 0.05"
                  className={inputCls}
                />
              </Field>
            </>
          ) : (
            <>
              <Field label="Range Min *">
                <input
                  type="number"
                  step="any"
                  value={rangeMin}
                  onChange={(e) => setRangeMin(e.target.value)}
                  placeholder="e.g. 4.9"
                  className={inputCls}
                />
              </Field>
              <Field label="Range Max *">
                <input
                  type="number"
                  step="any"
                  value={rangeMax}
                  onChange={(e) => setRangeMax(e.target.value)}
                  placeholder="e.g. 5.1"
                  className={inputCls}
                />
              </Field>
            </>
          )}
          <Field label="Unit (Opt)">
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="e.g. m/s, eV"
              className={inputCls}
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm font-semibold text-slate-700">
          {type === "NUMERICAL" && (
            <>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={allowDecimal}
                  onChange={(e) => setAllowDecimal(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span>Allow Decimal</span>
              </label>
              {allowDecimal && (
                <label className="inline-flex items-center gap-2">
                  <span>Decimal places:</span>
                  <input
                    type="number"
                    min={1}
                    max={4}
                    value={decimalPlaces}
                    onChange={(e) => setDecimalPlaces(e.target.value)}
                    className="w-16 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold"
                  />
                </label>
              )}
            </>
          )}
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allowNegative}
              onChange={(e) => setAllowNegative(e.target.checked)}
              className="h-4 w-4 rounded accent-blue-600"
            />
            <span>Allow Negative</span>
          </label>
        </div>
      </div>
    );
  }

  if (SUBJECTIVE_TYPES.has(type)) {
    return (
      <div className="space-y-3">
        <Field
          label="Model Written Answer Key"
          hint="Shown to students after grading and to teachers during manual evaluation (auto-LaTeX supported)."
        >
          <textarea
            rows={4}
            value={subjectiveAnswer}
            onChange={(e) => setSubjectiveAnswer(e.target.value)}
            placeholder="Write the key marking points, steps, or full derivation..."
            className={inputCls}
          />
        </Field>
        {subjectiveAnswer.trim() && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Preview
            </p>
            <MathText text={subjectiveAnswer} />
          </div>
        )}
      </div>
    );
  }

  return null;
}
