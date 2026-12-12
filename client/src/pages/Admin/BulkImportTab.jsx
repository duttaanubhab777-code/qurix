import MathText from "../../components/common/MathText.jsx";
import Button from "../../components/ui/Button.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import {
  AlertTriangleIcon,
  CheckIcon,
  DownloadIcon,
  LayersIcon,
} from "../../components/ui/Icons.jsx";
import { Chip, SectionCard } from "./StudioParts.jsx";
import { TYPE_META } from "./questionProfiles.js";

const OCR_LANG_OPTIONS = [
  { value: "eng", label: "English" },
  { value: "ben", label: "বাংলা" },
  { value: "eng+ben", label: "English + বাংলা" },
];

/**
 * Tab 2: Bulk PDF / Image OCR & Multi-Question Import.
 */
export default function BulkImportTab({
  profilePicker,
  syllabusPicker,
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
  bulk,
  saveSelectedCandidates,
}) {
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
      {profilePicker}

      <SectionCard
        step={1}
        title={domain === "ACADEMIC" ? "Destination syllabus" : "Destination category"}
        subtitle="All bulk-imported questions will be saved here as Drafts"
      >
        {syllabusPicker}
      </SectionCard>

      <SectionCard
        step={2}
        tone="blue"
        title="Upload PDF or Question Paper Photo"
        subtitle="Extracts questions, options, answers & solutions automatically"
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
            <Spinner className="h-9 w-9 text-blue-600" />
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

      {candidates.length > 0 && (
        <SectionCard
          step={3}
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
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                            Needs a fix
                          </span>
                        )}
                      </div>

                      <div className="break-words text-sm text-slate-900">
                        <MathText text={cand.stem} />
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
                                  <MathText text={o.text} />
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

                      <Button
                        size="xs"
                        variant="soft"
                        onClick={() => loadCandidateIntoStudio(cand)}
                      >
                        Edit in Studio
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sticky bottom-[76px] z-20 -mx-1 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_-8px_24px_rgba(11,26,74,0.1)] backdrop-blur">
            {bulk.running && (
              <div className="mb-2.5 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-300"
                  style={{ width: `${bulkPercent}%` }}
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
