import { useState } from "react";
import MathText from "../../components/common/MathText.jsx";
import { convertNaturalMathToLatex } from "../../utils/mathAutoConvert.js";
import Button from "../../components/ui/Button.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import BulkActivityPanel from "./BulkActivityPanel.jsx";
import {
  AlertTriangleIcon,
  CheckIcon,
  DownloadIcon,
  EditIcon,
  LayersIcon,
  PlusIcon,
  TrashIcon,
} from "../../components/ui/Icons.jsx";
import { Chip, Field, SectionCard, inputCls } from "./StudioParts.jsx";
import { TYPE_META } from "./questionProfiles.js";
import { OPTION_KEYS, OPTION_BASED_TYPES, SINGLE_CHOICE_TYPES, NUMERIC_TYPES } from "./questionForm.js";

const OCR_LANG_OPTIONS = [
  { value: "eng", label: "English" },
  { value: "ben", label: "বাংলা" },
  { value: "eng+ben", label: "English + বাংলা" },
];

const TYPE_SELECT_OPTIONS = Object.entries(TYPE_META).map(([value, meta]) => ({
  value,
  label: meta.label,
  sublabel: meta.hint,
}));

/**
 * Inline editor for a single PDF/OCR extracted candidate right inside Bulk Import.
 */
function InlineCandidateEditor({ cand, onSave, onCancel }) {
  const [type, setType] = useState(cand.type || "SINGLE_CORRECT");
  const [stem, setStem] = useState(cand.stem || "");
  const [options, setOptions] = useState(() =>
    cand.options?.length > 0
      ? cand.options.map((o) => ({ key: o.key, text: o.text || "" }))
      : OPTION_KEYS.slice(0, 4).map((key) => ({ key, text: "" }))
  );
  const [correctOptions, setCorrectOptions] = useState(cand.correctOptions || []);
  const [numericValue, setNumericValue] = useState(
    cand.numericValue !== null && cand.numericValue !== undefined ? String(cand.numericValue) : ""
  );
  const [unit, setUnit] = useState(cand.unit || "");
  const [solutionText, setSolutionText] = useState(cand.solutionText || "");
  const [isPyq, setIsPyq] = useState(Boolean(cand.pyq?.isPyq));
  const [pyqExamCode, setPyqExamCode] = useState(cand.pyq?.examCode || "");
  const [pyqYear, setPyqYear] = useState(cand.pyq?.year ? String(cand.pyq.year) : "");
  const [pyqShift, setPyqShift] = useState(cand.pyq?.shift || "");
  const [pyqReference, setPyqReference] = useState(cand.pyq?.reference || "");

  const handleAutoLatex = () => {
    setStem((prev) => convertNaturalMathToLatex(prev));
    setOptions((prev) =>
      prev.map((o) => ({ ...o, text: convertNaturalMathToLatex(o.text) }))
    );
    setSolutionText((prev) => convertNaturalMathToLatex(prev));
  };

  const toggleCorrect = (key) => {
    if (SINGLE_CHOICE_TYPES.has(type)) {
      setCorrectOptions([key]);
    } else {
      setCorrectOptions((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
    }
  };

  const addOpt = () => {
    if (options.length >= OPTION_KEYS.length) return;
    setOptions((prev) => [...prev, { key: OPTION_KEYS[prev.length], text: "" }]);
  };

  const handleSave = () => {
    const cleanOpts = OPTION_BASED_TYPES.has(type)
      ? options.filter((o) => o.text.trim())
      : [];
    const parsedNum = NUMERIC_TYPES.has(type) && numericValue.trim() !== ""
      ? Number(numericValue.trim())
      : null;

    onSave({
      ...cand,
      type,
      stem: stem.trim(),
      options: cleanOpts,
      correctOptions: OPTION_BASED_TYPES.has(type)
        ? correctOptions.filter((k) => cleanOpts.some((o) => o.key === k))
        : type === "TRUE_FALSE"
          ? correctOptions.length ? [correctOptions[0]] : []
          : [],
      numericValue: Number.isFinite(parsedNum) ? parsedNum : null,
      unit: unit.trim(),
      solutionText: solutionText.trim(),
      pyq: isPyq
        ? {
            isPyq: true,
            examCode: pyqExamCode.trim().toUpperCase() || null,
            year: pyqYear.trim() ? Number(pyqYear.trim()) : null,
            shift: pyqShift.trim() || null,
            reference:
              pyqReference.trim() ||
              [pyqExamCode.trim(), pyqYear.trim(), pyqShift.trim()].filter(Boolean).join(" "),
          }
        : { isPyq: false },
      warnings: [],
    });
  };

  return (
    <div className="mt-3 space-y-3 rounded-2xl border border-blue-200 bg-white p-3.5 shadow-xs sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <PopupSelect
          label="Question Type"
          value={type}
          onChange={(val) => {
            setType(val);
            if (SINGLE_CHOICE_TYPES.has(val) && correctOptions.length > 1) {
              setCorrectOptions([correctOptions[0]]);
            }
          }}
          options={TYPE_SELECT_OPTIONS}
        />
        {NUMERIC_TYPES.has(type) && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Numeric Answer">
              <input
                type="text"
                inputMode="decimal"
                value={numericValue}
                onChange={(e) => setNumericValue(e.target.value)}
                placeholder="e.g. 42"
                className={inputCls}
              />
            </Field>
            <Field label="Unit (Optional)">
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="m/s"
                className={inputCls}
              />
            </Field>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
            Question Text
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoLatex}
              className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
            >
              Auto-LaTeX
            </button>
            <button
              type="button"
              onClick={() => setIsPyq((v) => !v)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                isPyq
                  ? "border-purple-300 bg-purple-100 text-purple-800"
                  : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {isPyq ? "PYQ: ON" : "Mark PYQ"}
            </button>
          </div>
        </div>
        <textarea
          rows={3}
          value={stem}
          onChange={(e) => setStem(e.target.value)}
          className={inputCls}
        />
      </div>

      {isPyq && (
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-purple-200 bg-purple-50/50 p-2.5 sm:grid-cols-3">
          <Field label="PYQ Exam Code">
            <input
              type="text"
              value={pyqExamCode}
              onChange={(e) => setPyqExamCode(e.target.value.toUpperCase())}
              placeholder="JEE_MAIN / WBJEE"
              className={inputCls}
            />
          </Field>
          <Field label="Year">
            <input
              type="number"
              min={1980}
              max={2099}
              value={pyqYear}
              onChange={(e) => setPyqYear(e.target.value)}
              placeholder="2025"
              className={inputCls}
            />
          </Field>
          <Field label="Shift / Paper">
            <input
              type="text"
              value={pyqShift}
              onChange={(e) => setPyqShift(e.target.value)}
              placeholder="29 Jan Shift 1"
              className={inputCls}
            />
          </Field>
        </div>
      )}

      {stem.trim() && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
          <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Preview
          </span>
          <MathText text={convertNaturalMathToLatex(stem)} />
        </div>
      )}

      {OPTION_BASED_TYPES.has(type) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Options (tap letter to mark correct)
            </span>
            {options.length < OPTION_KEYS.length && (
              <Button size="xs" variant="ghost" icon={PlusIcon} onClick={addOpt}>
                Add option
              </Button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((o, idx) => {
              const isCorrect = correctOptions.includes(o.key);
              return (
                <div
                  key={o.key}
                  className={`flex items-center gap-2 rounded-xl border p-2 ${
                    isCorrect ? "border-emerald-400 bg-emerald-50/70" : "border-slate-200 bg-slate-50/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCorrect(o.key)}
                    aria-pressed={isCorrect}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold transition-all active:scale-90 ${
                      isCorrect
                        ? "bg-emerald-600 text-white"
                        : "border border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {o.key}
                  </button>
                  <input
                    type="text"
                    value={o.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item))
                      )
                    }
                    placeholder={`Option ${o.key}`}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {type === "TRUE_FALSE" && (
        <div className="flex gap-2">
          {["TRUE", "FALSE"].map((v) => (
            <Chip
              key={v}
              active={correctOptions[0] === v}
              onClick={() => setCorrectOptions([v])}
            >
              {v}
            </Chip>
          ))}
        </div>
      )}

      <Field label="Solution / Model Answer (Optional)">
        <textarea
          rows={2}
          value={solutionText}
          onChange={(e) => setSolutionText(e.target.value)}
          placeholder="Step-by-step explanation..."
          className={inputCls}
        />
      </Field>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button size="xs" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="xs" variant="success" icon={CheckIcon} onClick={handleSave}>
          Save Changes
        </Button>
      </div>
    </div>
  );
}

/**
 * Tab 2: Bulk PDF / Image OCR & Multi-Question Import with inline question editing.
 */
export default function BulkImportTab({
  profilePicker,
  syllabusPicker,
  lockedBar,
  domain,
  ocrLang,
  setOcrLang,
  ocrLoading,
  ocrResult,
  handleOcrFileChange,
  selectedCands,
  setSelectedCands,
  savedCands,
  candidateChecks,
  toggleCandidate,
  loadCandidateIntoStudio,
  onUpdateCandidate,
  onRemoveCandidate,
  bulk,
  saveSelectedCandidates,
}) {
  const [editingIndex, setEditingIndex] = useState(null);
  const bulkPercent = bulk.total ? Math.round((bulk.done / bulk.total) * 100) : 0;
  const candidates = ocrResult?.candidates || [];

  const selectAllUnsaved = () => {
    setSelectedCands(
      new Set(candidates.filter((c) => !savedCands.has(c.index)).map((c) => c.index))
    );
  };

  const selectReadyOnly = () => {
    setSelectedCands(
      new Set(
        candidates
          .filter((c) => !savedCands.has(c.index) && (candidateChecks[c.index] || []).length === 0)
          .map((c) => c.index)
      )
    );
  };

  return (
    <div className="space-y-4">
      {lockedBar ? (
        lockedBar
      ) : (
        <>
          {profilePicker}
          <SectionCard
            step={1}
            title={domain === "ACADEMIC" ? "Destination syllabus" : "Destination category"}
            subtitle="All bulk-imported questions will be saved here as Drafts"
          >
            {syllabusPicker}
          </SectionCard>
        </>
      )}

      <SectionCard
        step={lockedBar ? 1 : 2}
        tone="blue"
        title="Upload PDF or Question Paper Photo"
        subtitle="Extracts questions, options, answers & solutions — edit any question inline before saving"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
            OCR Language:
          </span>
          {OCR_LANG_OPTIONS.map((opt) => (
            <Chip
              key={opt.value}
              active={ocrLang === opt.value}
              onClick={() => setOcrLang(opt.value)}
            >
              {opt.label}
            </Chip>
          ))}
        </div>

        <label
          className={`flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-7 text-center transition-all sm:p-10 ${
            ocrLoading
              ? "cursor-wait border-blue-300 bg-blue-50/60"
              : "border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40"
          }`}
        >
          {ocrLoading ? (
            <div className="w-full max-w-xl" onClick={(e) => e.preventDefault()}>
              <BulkActivityPanel
                title="Extracting & analysing questions..."
                subtitle="Running OCR and smart question parser in the background"
                steps={[
                  "Uploading & queuing file",
                  "Extracting text & equations",
                  "Detecting questions & options",
                  "Formatting LaTeX & metadata",
                ]}
                autoCycleMs={1500}
              />
            </div>
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <LayersIcon className="h-6 w-6" />
            </div>
          )}
          <span className="mt-3 text-sm font-extrabold text-[#0B1A4A] sm:text-base">
            {ocrLoading
              ? "Extracting & analysing questions..."
              : "Tap to select PDF or Image (max 15 MB)"}
          </span>
          <span className="mt-1 text-xs text-slate-500">
            Supports text PDFs and clear JPG / PNG / WebP photos
          </span>
          <input
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            disabled={ocrLoading}
            onChange={handleOcrFileChange}
            className="hidden"
          />
        </label>
      </SectionCard>

      {ocrResult?.warnings?.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-extrabold">Import warning</p>
              <ul className="list-disc space-y-1 pl-4 text-xs font-medium text-amber-900">
                {ocrResult.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {candidates.length > 0 && (
        <SectionCard
          step={lockedBar ? 2 : 3}
          tone="green"
          title={`Detected Questions (${candidates.length})`}
          subtitle={ocrResult?.fileName || "Parsed candidates"}
          right={
            <div className="flex flex-wrap gap-1.5">
              <Button size="xs" variant="outline" onClick={selectReadyOnly}>
                Ready only
              </Button>
              <Button size="xs" variant="outline" onClick={selectAllUnsaved}>
                Select all
              </Button>
              <Button size="xs" variant="ghost" onClick={() => setSelectedCands(new Set())}>
                Clear
              </Button>
            </div>
          }
        >
          <div className="space-y-3">
            {candidates.map((cand) => {
              const checked = selectedCands.has(cand.index);
              const isSaved = savedCands.has(cand.index);
              const isEditing = editingIndex === cand.index;
              const problems = candidateChecks[cand.index] || [];
              const confTone =
                (cand.confidence || 0) >= 0.75
                  ? "bg-emerald-50 text-emerald-700"
                  : (cand.confidence || 0) >= 0.5
                    ? "bg-amber-50 text-amber-800"
                    : "bg-red-50 text-red-700";

              return (
                <div
                  key={cand.index}
                  className={`rounded-2xl border p-3.5 transition-colors sm:p-4 ${
                    isSaved
                      ? "border-emerald-200 bg-emerald-50/50"
                      : checked
                        ? "border-blue-300 bg-blue-50/30"
                        : "border-slate-200 bg-slate-50/60"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      disabled={isSaved}
                      onClick={() => toggleCandidate(cand.index)}
                      aria-pressed={checked}
                      aria-label={`Select question ${cand.index}`}
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90 ${
                        isSaved
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : checked
                            ? "border-blue-600 bg-blue-600 text-white"
                            : "border-slate-300 bg-white"
                      }`}
                    >
                      {(checked || isSaved) && <CheckIcon className="h-4 w-4" />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                        <span className="rounded-full bg-[#0B1A4A] px-2.5 py-0.5 text-white">
                          #{cand.number ?? cand.index}
                        </span>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">
                          {TYPE_META[cand.type]?.label || cand.type}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                          {cand.language}
                        </span>
                        {cand.pyq?.isPyq && (
                          <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-purple-800">
                            PYQ • {cand.pyq.reference || [cand.pyq.examCode, cand.pyq.year, cand.pyq.shift].filter(Boolean).join(" ")}
                          </span>
                        )}
                        <span className={`rounded-full px-2.5 py-0.5 ${confTone}`}>
                          {Math.round((cand.confidence || 0) * 100)}% sure
                        </span>
                        {isSaved ? (
                          <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-white">
                            Saved as draft
                          </span>
                        ) : problems.length === 0 ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                            Ready
                          </span>
                        ) : problems.some((e) =>
                            /mark (?:exactly|at least) 1 correct option|enter the exact answer|add a model answer/i.test(e)
                          ) ? (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                            Answer needed
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                            Needs a fix
                          </span>
                        )}
                      </div>

                      {isEditing ? (
                        <InlineCandidateEditor
                          cand={cand}
                          onCancel={() => setEditingIndex(null)}
                          onSave={(updated) => {
                            onUpdateCandidate?.(cand.index, updated);
                            setEditingIndex(null);
                          }}
                        />
                      ) : (
                        <>
                          <div className="break-words text-sm text-slate-900">
                            <MathText text={convertNaturalMathToLatex(cand.stem)} />
                          </div>

                          {cand.options?.length > 0 && (
                            <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
                              {cand.options.map((o) => {
                                const correct = cand.correctOptions?.includes(o.key);
                                return (
                                  <li
                                    key={o.key}
                                    className={`flex min-w-0 items-start gap-2 rounded-xl px-2.5 py-1.5 ${
                                      correct
                                        ? "bg-emerald-100 font-semibold text-emerald-900"
                                        : "bg-white text-slate-700"
                                    }`}
                                  >
                                    <span className="font-extrabold">{o.key}.</span>
                                    <span className="min-w-0 break-words">
                                      <MathText text={convertNaturalMathToLatex(o.text)} />
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {cand.numericValue !== null && cand.numericValue !== undefined && (
                            <p className="text-sm font-bold text-emerald-800">
                              Answer: {cand.numericValue}
                              {cand.unit ? ` ${cand.unit}` : ""}
                            </p>
                          )}

                          {cand.solutionText && (
                            <div className="rounded-xl bg-blue-50/60 px-3 py-2 text-xs text-slate-700">
                              <b className="text-blue-800">Solution:</b>{" "}
                              <MathText text={cand.solutionText} />
                            </div>
                          )}

                          {!isSaved && (problems.length > 0 || cand.warnings?.length > 0) && (
                            <ul className="space-y-0.5 text-xs font-semibold text-amber-800">
                              {[...new Set([...problems, ...(cand.warnings || [])])]
                                .slice(0, 3)
                                .map((w) => (
                                  <li key={w} className="flex items-start gap-1.5">
                                    <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                    <span>{w}</span>
                                  </li>
                                ))}
                            </ul>
                          )}

                          {!isSaved && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <Button
                                size="xs"
                                variant="primary"
                                icon={EditIcon}
                                onClick={() => setEditingIndex(cand.index)}
                              >
                                Edit Here
                              </Button>
                              <Button
                                size="xs"
                                variant="soft"
                                onClick={() => loadCandidateIntoStudio(cand)}
                              >
                                Open in Studio
                              </Button>
                              {onRemoveCandidate && (
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  icon={TrashIcon}
                                  onClick={() => onRemoveCandidate(cand.index)}
                                  className="text-red-600 hover:bg-red-50"
                                >
                                  Remove
                                </Button>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sticky bottom-[76px] z-20 -mx-1 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(11,26,74,0.1)]">
            {bulk.running && (
              <div className="mb-3">
                <BulkActivityPanel
                  title={`Saving question ${Math.min(bulk.done + 1, bulk.total)}/${bulk.total}...`}
                  subtitle="Validating rules, checking duplicates & saving to question bank"
                  steps={[
                    "Validating question rules",
                    "Checking duplicates",
                    "Saving to database",
                    "Updating syllabus counts",
                  ]}
                  activeStepIndex={bulk.done >= bulk.total ? 3 : 2}
                  percent={bulkPercent}
                  statsText={`Processed ${bulk.done} of ${bulk.total} • Saved: ${bulk.saved} • Failed: ${bulk.failed}`}
                />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-bold text-slate-700">
                {bulk.running
                  ? `Saving ${bulk.done} / ${bulk.total}`
                  : `${selectedCands.size} selected`}
              </span>
              <Button
                variant="success"
                size="lg"
                icon={DownloadIcon}
                loading={bulk.running}
                loadingText={`Saving ${bulk.done}/${bulk.total}...`}
                disabled={selectedCands.size === 0}
                onClick={saveSelectedCandidates}
                className="ml-auto w-full sm:w-auto"
              >
                Save selected as Draft
              </Button>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
