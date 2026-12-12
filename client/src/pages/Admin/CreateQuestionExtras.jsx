import MathText from "../../components/common/MathText.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import { CloseIcon, ImageIcon, SparklesIcon } from "../../components/ui/Icons.jsx";
import { Chip, Collapsible, Field, SectionCard, inputCls, labelCls } from "./StudioParts.jsx";

const DIFFICULTY_OPTIONS = [
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

const NATURE_OPTIONS = [
  { value: "", label: "Not Specified" },
  { value: "CONCEPTUAL", label: "Conceptual" },
  { value: "FORMULA_BASED", label: "Formula Based" },
  { value: "NUMERICAL_HEAVY", label: "Numerical Heavy" },
  { value: "MEMORY_BASED", label: "Memory Based" },
  { value: "MULTI_CONCEPT", label: "Multi-Concept (Advanced)" },
];

const LANGUAGE_OPTIONS = [
  { value: "EN", label: "English (EN)" },
  { value: "BN", label: "বাংলা (BN)" },
];

const TERM_OPTIONS = [
  { value: "", label: "None / Full Year" },
  { value: "SEM_1", label: "Semester 1 (Class 11)" },
  { value: "SEM_2", label: "Semester 2 (Class 11)" },
  { value: "SEM_3", label: "Semester 3 (Class 12)" },
  { value: "SEM_4", label: "Semester 4 (Class 12)" },
];

const STRATEGY_OPTIONS = [
  { value: "EXACT_MATCH", label: "Exact Match", sublabel: "JEE Main / NEET / WBJEE Cat-1" },
  { value: "NUMERICAL_TOLERANCE", label: "Numerical Tolerance", sublabel: "Range or ± tolerance" },
  { value: "PARTIAL_PROPORTIONAL", label: "Partial Proportional", sublabel: "WBJEE Category-3" },
  { value: "PARTIAL_PER_OPTION", label: "Partial Per Option", sublabel: "JEE Advanced (+1/opt)" },
  { value: "MANUAL", label: "Manual Grading", sublabel: "Board short / long answers" },
];

const PYQ_EXAM_OPTIONS = [
  { value: "JEE_MAIN", label: "JEE Main" },
  { value: "JEE_ADV", label: "JEE Advanced" },
  { value: "WBJEE", label: "WBJEE" },
  { value: "NEET_UG", label: "NEET UG" },
  { value: "WBCHSE_11", label: "WBCHSE Class 11" },
  { value: "WBCHSE_12", label: "WBCHSE Class 12" },
  { value: "CBSE_12", label: "CBSE Class 12" },
];

/**
 * Step 4 (Exam Presets, Marks & Solution) + Collapsible More Options (Difficulty, PYQ, Tags, Exams, etc.).
 */
export default function CreateQuestionExtras({
  domain,
  profile,
  applyPreset,
  // Scoring
  scoringStrategy,
  setScoringStrategy,
  positiveMarks,
  setPositiveMarks,
  negativeMarks,
  setNegativeMarks,
  partialMarks,
  setPartialMarks,
  // Solution
  solutionHint,
  setSolutionHint,
  solutionText,
  setSolutionText,
  solutionAssets,
  openCropper,
  removeAsset,
  // More options
  moreOpen,
  setMoreOpen,
  difficulty,
  setDifficulty,
  nature,
  setNature,
  language,
  setLanguage,
  term,
  setTerm,
  classLevels,
  toggleClassLevel,
  exams,
  selectedExamIds,
  toggleExamId,
  estimatedTimeSec,
  setEstimatedTimeSec,
  tagsInput,
  setTagsInput,
  // PYQ
  isPyq,
  setIsPyq,
  pyqExamCode,
  setPyqExamCode,
  pyqYear,
  setPyqYear,
  pyqShift,
  setPyqShift,
  pyqReference,
  setPyqReference,
}) {
  return (
    <>
      {/* Step 4: Marking & Solution */}
      <SectionCard
        step={4}
        tone="blue"
        title="Marks & Solution"
        subtitle={`1-tap ${profile.label} marking presets + optional step-by-step explanation`}
      >
        {/* Exam-specific 1-tap presets */}
        {profile.presets?.length > 0 && (
          <div>
            <p className={labelCls}>{profile.label} Quick Presets</p>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap">
              {profile.presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0B1A4A] transition-all hover:border-blue-400 hover:bg-blue-50 active:scale-[0.97]"
                >
                  <SparklesIcon className="h-3.5 w-3.5 text-blue-600" />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Compact marks row */}
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          <Field label="+ Marks">
            <input
              type="number"
              min={0}
              step="0.5"
              value={positiveMarks}
              onChange={(e) => setPositiveMarks(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="- Negative">
            <input
              type="number"
              min={0}
              step="0.25"
              value={negativeMarks}
              onChange={(e) => setNegativeMarks(e.target.value)}
              className={inputCls}
            />
          </Field>
          <Field label="Partial / Opt">
            <input
              type="number"
              min={0}
              step="0.25"
              value={partialMarks}
              onChange={(e) => setPartialMarks(e.target.value)}
              className={inputCls}
            />
          </Field>
          <div className="col-span-3 sm:col-span-1">
            <PopupSelect
              label="Difficulty"
              value={difficulty}
              onChange={setDifficulty}
              options={DIFFICULTY_OPTIONS}
            />
          </div>
        </div>

        {/* Solution */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className={`${labelCls} mb-0`}>Step-by-step Solution (Optional)</label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-all hover:border-blue-300 hover:bg-blue-50 active:scale-95">
              <ImageIcon className="h-3.5 w-3.5 text-blue-600" />
              <span>Add image</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) openCropper(f, "solution");
                }}
              />
            </label>
          </div>
          <textarea
            rows={3}
            value={solutionText}
            onChange={(e) => setSolutionText(e.target.value)}
            placeholder="e.g. Using E_n = -13.6/n^2 eV, for n = 2 we get E_2 = -3.4 eV."
            className={inputCls}
          />
          {solutionText.trim() && (
            <div className="mt-2 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800">
              <MathText text={solutionText} />
            </div>
          )}
          {solutionAssets.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {solutionAssets.map((a) => (
                <div key={a.publicId} className="relative">
                  <img
                    src={a.secureUrl}
                    alt={a.altText}
                    className="h-20 rounded-xl border border-slate-200 bg-white object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => removeAsset("solution", a.publicId)}
                    aria-label="Remove solution image"
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white shadow-sm"
                  >
                    <CloseIcon className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </SectionCard>

      {/* Collapsible More Options (All Advanced Fields Kept Cleanly Accessible) */}
      <Collapsible
        open={moreOpen}
        onToggle={() => setMoreOpen((v) => !v)}
        title="More Options (PYQ, Exams, Language, Strategy, Hint & Tags)"
        subtitle={`Currently: ${language} • ${difficulty} • ${estimatedTimeSec}s${isPyq ? ` • PYQ ${pyqExamCode} ${pyqYear}` : ""}`}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <PopupSelect
            label="Language"
            value={language}
            onChange={setLanguage}
            options={LANGUAGE_OPTIONS}
          />
          <PopupSelect
            label="Question Nature"
            value={nature}
            onChange={setNature}
            options={NATURE_OPTIONS}
          />
          <PopupSelect
            label="Scoring Strategy"
            value={scoringStrategy}
            onChange={setScoringStrategy}
            options={STRATEGY_OPTIONS}
          />
          <Field label="Est. Time (sec)">
            <input
              type="number"
              min={5}
              max={3600}
              value={estimatedTimeSec}
              onChange={(e) => setEstimatedTimeSec(e.target.value)}
              className={inputCls}
            />
          </Field>
        </div>

        {domain === "ACADEMIC" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <PopupSelect
                label="Semester / Term"
                value={term}
                onChange={setTerm}
                options={TERM_OPTIONS}
              />
              <div>
                <p className={labelCls}>Class Level</p>
                <div className="flex gap-2">
                  {["11", "12"].map((lvl) => (
                    <Chip
                      key={lvl}
                      active={classLevels.includes(lvl)}
                      onClick={() => toggleClassLevel(lvl)}
                      activeClass="border-blue-600 bg-blue-600 text-white shadow-sm"
                      className="flex-1 py-3 text-sm"
                    >
                      Class {lvl}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>

            {exams.length > 0 && (
              <div>
                <p className={labelCls}>Target Exams (Tap to tag)</p>
                <div className="flex flex-wrap gap-2">
                  {exams.map((ex) => (
                    <Chip
                      key={ex._id}
                      active={selectedExamIds.includes(ex._id)}
                      onClick={() => toggleExamId(ex._id)}
                    >
                      {ex.name}
                    </Chip>
                  ))}
                </div>
              </div>
            )}

            {/* PYQ Source */}
            <div className="space-y-3 rounded-2xl border border-purple-200/80 bg-purple-50/45 p-4">
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-bold text-purple-950">
                <input
                  type="checkbox"
                  checked={isPyq}
                  onChange={(e) => setIsPyq(e.target.checked)}
                  className="h-4 w-4 rounded accent-purple-600"
                />
                <span>Mark as Previous Year Question (PYQ)</span>
              </label>

              {isPyq && (
                <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-4">
                  <PopupSelect
                    label="PYQ Exam"
                    value={pyqExamCode}
                    onChange={setPyqExamCode}
                    options={PYQ_EXAM_OPTIONS}
                  />
                  <Field label="Year">
                    <input
                      type="number"
                      min={1980}
                      max={2035}
                      value={pyqYear}
                      onChange={(e) => setPyqYear(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Shift / Paper">
                    <input
                      type="text"
                      value={pyqShift}
                      onChange={(e) => setPyqShift(e.target.value)}
                      placeholder="e.g. Jan 27 Shift 1"
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Reference (Opt)">
                    <input
                      type="text"
                      value={pyqReference}
                      onChange={(e) => setPyqReference(e.target.value)}
                      placeholder="e.g. NCERT Ch-4"
                      className={inputCls}
                    />
                  </Field>
                </div>
              )}
            </div>
          </>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hint (Optional, Auto-LaTeX)">
            <input
              type="text"
              value={solutionHint}
              onChange={(e) => setSolutionHint(e.target.value)}
              placeholder="e.g. Apply conservation of angular momentum L = Iω"
              className={inputCls}
            />
          </Field>
          <Field label="Tags (Comma-separated)">
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="e.g. high-weightage, formula, tricky"
              className={inputCls}
            />
          </Field>
        </div>
      </Collapsible>
    </>
  );
}
