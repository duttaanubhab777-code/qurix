import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { catalogueApi } from "../../services/catalogue.api.js";
import { testApi } from "../../services/test.api.js";
import { formatDuration, getErrorMessage } from "../../utils/format.js";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import {
  PlayIcon,
  SparklesIcon,
  ClockIcon,
  LayersIcon,
  AlertTriangleIcon,
} from "../../components/ui/Icons.jsx";

const DOMAIN_OPTIONS = [
  {
    value: "ACADEMIC",
    label: "Academic (JEE / WBJEE / NEET / Boards)",
    sublabel: "Syllabus-linked subjects, chapters & target exams",
  },
  {
    value: "NON_ACADEMIC",
    label: "Non-Academic (Fun Quiz / Trivia)",
    sublabel: "General knowledge, anime, pop culture",
  },
];

const LANGUAGE_OPTIONS = [
  { value: "EN", label: "English (EN)" },
  { value: "BN", label: "বাংলা (BN)" },
  { value: "ALL", label: "Both (EN + BN)" },
];

const OBJECTIVE_TYPES = [
  "SINGLE_CORRECT",
  "MULTIPLE_CORRECT",
  "INTEGER",
  "NUMERICAL",
  "ASSERTION_REASON",
  "MATRIX_MATCH",
  "TRUE_FALSE",
];

const ALL_QUESTION_TYPE_CHIPS = [
  { value: "SINGLE_CORRECT", label: "Single Correct (MCQ)" },
  { value: "MULTIPLE_CORRECT", label: "Multiple Correct" },
  { value: "INTEGER", label: "Integer" },
  { value: "NUMERICAL", label: "Numerical" },
  { value: "MATRIX_MATCH", label: "Column Match" },
  { value: "ASSERTION_REASON", label: "Assertion-Reason" },
  { value: "TRUE_FALSE", label: "True / False" },
  { value: "SHORT_ANSWER", label: "Short Answer (Written)" },
  { value: "LONG_ANSWER", label: "Long / Broad Answer" },
];

const FORMAT_PRESETS = [
  {
    key: "OBJECTIVE",
    label: "Objective Only (No Broad)",
    types: OBJECTIVE_TYPES,
  },
  {
    key: "MCQ",
    label: "MCQ Only",
    types: ["SINGLE_CORRECT", "MULTIPLE_CORRECT"],
  },
  {
    key: "NUMERIC",
    label: "Integer / Numerical",
    types: ["INTEGER", "NUMERICAL"],
  },
  {
    key: "ALL",
    label: "All (incl. Broad / Written)",
    types: ALL_QUESTION_TYPE_CHIPS.map((c) => c.value),
  },
];

const QUICK_COUNTS = [10, 15, 20, 30, 45, 90];

export default function PracticePage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState("blueprints");
  const [blueprints, setBlueprints] = useState([]);
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [language, setLanguage] = useState("EN");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  // Custom Practice form
  const [domain, setDomain] = useState("ACADEMIC");
  const [examId, setExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [categorySlug, setCategorySlug] = useState("pop-culture-fun");
  const [questionCount, setQuestionCount] = useState(15);
  const [isPyq, setIsPyq] = useState(false);
  // Default: Objective Only (excludes SHORT_ANSWER & LONG_ANSWER broad questions)
  const [selectedTypes, setSelectedTypes] = useState(OBJECTIVE_TYPES);

  useEffect(() => {
    Promise.all([
      testApi.listBlueprints({ limit: 200 }),
      catalogueApi.listSubjects({ isActive: true, limit: 200 }),
      catalogueApi.listExams({ isActive: true, limit: 200 }),
    ])
      .then(([bpRes, subRes, examRes]) => {
        setBlueprints(bpRes?.data?.blueprints || []);
        setSubjects(subRes?.data?.subjects || []);
        setExams(examRes?.data?.exams || []);
      })
      .catch((err) => {
        setError(getErrorMessage(err, "Could not load practice catalogue. Please refresh to retry."));
      });
  }, []);

  useEffect(() => {
    if (!subjectId) {
      setChapters([]);
      setChapterId("");
      return;
    }
    catalogueApi
      .listChapters({ subjectId, isActive: true, limit: 100 })
      .then((res) => setChapters(res?.data?.chapters || []))
      .catch(() => setChapters([]));
  }, [subjectId]);

  const examOptions = useMemo(
    () => [
      { value: "", label: "All Exams", sublabel: "Mix questions across all target exams" },
      ...exams.map((ex) => ({
        value: ex._id,
        label: ex.name,
        sublabel: [ex.code, ex.category].filter(Boolean).join(" • ") || undefined,
      })),
    ],
    [exams]
  );

  const subjectOptions = useMemo(
    () => [
      ...(examId
        ? [{ value: "", label: "All Subjects", sublabel: "Include all subjects for selected exam" }]
        : []),
      ...subjects.map((s) => ({
        value: s._id,
        label: s.name,
        sublabel: s.code,
      })),
    ],
    [subjects, examId]
  );

  const chapterOptions = useMemo(
    () => [
      { value: "", label: "All Chapters", sublabel: "Mix questions across full subject" },
      ...chapters.map((c) => ({
        value: c._id,
        label: c.title || c.name,
        sublabel: c.term || undefined,
      })),
    ],
    [chapters]
  );

  const handleExamChange = (nextExamId) => {
    setExamId(nextExamId);
    const ex = exams.find((item) => item._id === nextExamId);
    if (ex?.category === "BOARD") {
      setSelectedTypes(ALL_QUESTION_TYPE_CHIPS.map((c) => c.value));
    } else if (ex) {
      setSelectedTypes(OBJECTIVE_TYPES);
    }
  };

  const toggleQuestionType = (typeValue) => {
    setSelectedTypes((prev) => {
      if (prev.includes(typeValue)) {
        if (prev.length === 1) return prev; // Keep at least 1 selected
        return prev.filter((t) => t !== typeValue);
      }
      return [...prev, typeValue];
    });
  };

  const activePresetKey = useMemo(() => {
    const sorted = [...selectedTypes].sort().join(",");
    const found = FORMAT_PRESETS.find(
      (p) => [...p.types].sort().join(",") === sorted
    );
    return found?.key || "CUSTOM";
  }, [selectedTypes]);

  const launchGeneratedTest = async (payload, key) => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    setError("");
    setBusyId(key);
    try {
      const genRes = await testApi.generateAuto(payload);
      const testId = genRes.data.test._id;
      const startRes = await testApi.startAttempt({ testId, platform: "WEB" });
      navigate(`/test/${startRes.data.attempt._id}`, {
        state: { attempt: startRes.data.attempt, test: startRes.data.test },
      });
    } catch (err) {
      setError(getErrorMessage(err, "Could not generate test"));
    } finally {
      setBusyId("");
    }
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (domain === "ACADEMIC" && !subjectId && !examId) {
      setError("Please select a Target Exam or a Subject first.");
      return;
    }
    const payload =
      domain === "ACADEMIC"
        ? {
            domain: "ACADEMIC",
            testKind: chapterId ? "CHAPTER_WISE" : "FULL_SYLLABUS",
            language,
            ...(examId && { examId }),
            subjectIds: subjectId ? [subjectId] : [],
            chapterIds: chapterId ? [chapterId] : [],
            questionTypes: selectedTypes,
            questionCount: Number(questionCount),
            ...(isPyq && { isPyq: true }),
          }
        : {
            domain: "NON_ACADEMIC",
            testKind: "FUN_QUIZ",
            language,
            categorySlug,
            questionCount: Number(questionCount),
          };
    launchGeneratedTest(payload, "custom");
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1A4A]">
            Practice &amp; Mock Tests
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Choose an official exam blueprint or build a targeted practice test for JEE Main, JEE Advanced, WBJEE, or Boards.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setLanguage(opt.value)}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
                language === opt.value
                  ? "bg-[#0B1A4A] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        {[
          { key: "blueprints", label: "Exam Blueprints" },
          { key: "custom", label: "Custom Practice Builder" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-3 text-sm font-bold border-b-2 transition-colors ${
              tab === t.key
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-medium text-red-700">
          <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {tab === "blueprints" ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {blueprints.map((bp) => (
            <div
              key={bp._id}
              className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs hover:border-blue-300 hover:shadow-md transition-all"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {bp.domain}
                  </span>
                  {bp.term && (
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                      {bp.term}
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-lg font-bold text-slate-900">{bp.title}</h2>
                <div className="mt-3 flex flex-wrap gap-3 text-sm text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <ClockIcon className="w-4 h-4 text-slate-400" />
                    {formatDuration(bp.durationSeconds)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <LayersIcon className="w-4 h-4 text-slate-400" />
                    {bp.sections?.length || 0} sections
                  </span>
                  <span className="font-bold text-[#0B1A4A]">
                    {bp.totalMarks} Marks
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={busyId === bp._id}
                onClick={() =>
                  launchGeneratedTest({ blueprintId: bp._id, language }, bp._id)
                }
                className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0B1A4A] py-3 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60 transition-colors"
              >
                <PlayIcon className="w-4 h-4" />
                <span>
                  {busyId === bp._id
                    ? "Generating..."
                    : `Start (${language === "ALL" ? "EN+BN" : language})`}
                </span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <form
          onSubmit={handleCustomSubmit}
          className="max-w-3xl rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs space-y-5"
        >
          {/* Row 1: Domain + Language */}
          <div className="grid gap-4 sm:grid-cols-2">
            <PopupSelect
              label="Domain"
              value={domain}
              onChange={setDomain}
              options={DOMAIN_OPTIONS}
            />

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Question Language
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-50 p-1">
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLanguage(opt.value)}
                    className={`rounded-xl py-2.5 px-2 text-xs font-bold transition-colors ${
                      language === opt.value
                        ? "bg-[#0B1A4A] text-white shadow-xs"
                        : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    {opt.value === "ALL" ? "Both" : opt.value === "EN" ? "English" : "বাংলা"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {domain === "ACADEMIC" ? (
            <>
              {/* Row 2: Target Exam + Subject + Chapter */}
              <div className="grid gap-4 sm:grid-cols-2">
                <PopupSelect
                  label="Target Exam (JEE Main / Adv / WBJEE / Boards)"
                  value={examId}
                  onChange={handleExamChange}
                  options={examOptions}
                  placeholder="All Exams"
                  searchable
                />

                <PopupSelect
                  label={examId ? "Subject (Optional)" : "Subject"}
                  value={subjectId}
                  onChange={(val) => {
                    setSubjectId(val);
                    setChapterId("");
                  }}
                  options={subjectOptions}
                  placeholder={examId ? "All Subjects" : "Choose Subject"}
                  searchable
                />

                <PopupSelect
                  label="Chapter (Optional)"
                  value={chapterId}
                  onChange={setChapterId}
                  options={chapterOptions}
                  placeholder={subjectId ? "All Chapters" : "Select subject first"}
                  disabled={!subjectId}
                  searchable
                />

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                    Number of Questions
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(e.target.value)}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] font-semibold outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_COUNTS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setQuestionCount(n)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          Number(questionCount) === n
                            ? "bg-blue-600 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {n} Qs
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Row 3: Question Format / Types (Broad opt-in) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[#0B1A4A]">
                      Question Format &amp; Types
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Broad / Short Answer written questions are OFF by default for fast objective practice.
                    </p>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-1.5">
                  {FORMAT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setSelectedTypes(preset.types)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors ${
                        activePresetKey === preset.key
                          ? "border-[#0B1A4A] bg-[#0B1A4A] text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Individual Type Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ALL_QUESTION_TYPE_CHIPS.map((chip) => {
                    const active = selectedTypes.includes(chip.value);
                    const isSubj =
                      chip.value === "SHORT_ANSWER" || chip.value === "LONG_ANSWER";
                    return (
                      <button
                        key={chip.value}
                        type="button"
                        onClick={() => toggleQuestionType(chip.value)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border transition-colors ${
                          active
                            ? isSubj
                              ? "border-amber-500 bg-amber-50 text-amber-900"
                              : "border-blue-600 bg-blue-50 text-blue-800"
                            : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPyq}
                  onChange={(e) => setIsPyq(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Previous Year Questions (PYQ) only</span>
              </label>
            </>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Category Slug
                </label>
                <input
                  type="text"
                  required
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  placeholder="pop-culture-fun, marvel-comics, anime"
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                  Number of Questions
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] font-semibold outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busyId === "custom"}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            <SparklesIcon className="w-4 h-4" />
            <span>
              {busyId === "custom" ? "Generating Practice Test..." : "Generate & Start Test"}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}
