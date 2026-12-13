import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { FUN_CATEGORIES } from "../Admin/questionProfiles.js";
import { useToast } from "../../context/ToastContext.jsx";
import { catalogueApi } from "../../services/catalogue.api.js";
import { testApi } from "../../services/test.api.js";
import { formatDuration, getErrorMessage } from "../../utils/format.js";
import { useCachedQuery } from "../../utils/queryCache.js";
import {
  Card,
  Badge,
  Button,
  Tabs,
  Segmented,
  Field,
  Input,
  Checkbox,
  Skeleton,
  EmptyState,
  ErrorState,
  PopupSelect,
} from "../../components/ui/index.js";
import {
  PlayIcon,
  SparklesIcon,
  ClockIcon,
  LayersIcon,
  ChevronLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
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
  { value: "EN", label: "English" },
  { value: "BN", label: "বাংলা" },
  { value: "ALL", label: "Both" },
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
    label: "Objective Only",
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
    label: "All (incl. Written)",
    types: ALL_QUESTION_TYPE_CHIPS.map((c) => c.value),
  },
];

const QUICK_COUNTS = [10, 15, 20, 30, 45, 90];

const STEPS = [
  { num: 1, label: "Domain" },
  { num: 2, label: "Scope" },
  { num: 3, label: "Format" },
  { num: 4, label: "Review" },
];

function getBlueprintTint(bp) {
  const title = (bp.title || "").toUpperCase();
  if (bp.domain === "NON_ACADEMIC") return { border: "border-t-warning", tone: "warning" };
  if (title.includes("WBJEE")) return { border: "border-t-success", tone: "success" };
  if (title.includes("ADVANCED")) return { border: "border-t-danger", tone: "danger" };
  if (title.includes("NEET")) return { border: "border-t-info", tone: "info" };
  return { border: "border-t-primary", tone: "primary" };
}

export default function PracticePage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const navState = location.state || {};

  const [tab, setTab] = useState(navState.tab === "custom" ? "custom" : "blueprints");
  useEffect(() => {
    if (location.state?.tab) setTab(location.state.tab);
  }, [location.key]);
  const [step, setStep] = useState(1);

  const [chapters, setChapters] = useState([]);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState("");

  // Custom Practice wizard state
  const [language, setLanguage] = useState("EN");
  const [domain, setDomain] = useState(navState.domain || "ACADEMIC");
  const [examId, setExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [categorySlug, setCategorySlug] = useState("pop-culture-fun");
  const [questionCount, setQuestionCount] = useState(navState.count || 15);
  const [isPyq, setIsPyq] = useState(Boolean(navState.isPyq));
  const [selectedTypes, setSelectedTypes] = useState(() => {
    if (navState.preset) {
      const found = FORMAT_PRESETS.find((p) => p.key === navState.preset);
      if (found) return found.types;
    }
    return OBJECTIVE_TYPES;
  });

  const fetchCatalogue = useCallback(async () => {
    const [bpRes, subRes, examRes] = await Promise.all([
      testApi.listBlueprints({ limit: 200 }),
      catalogueApi.listSubjects({ isActive: true, limit: 200 }),
      catalogueApi.listExams({ isActive: true, limit: 200 }),
    ]);
    return {
      blueprints: bpRes?.data?.blueprints || [],
      subjects: subRes?.data?.subjects || [],
      exams: examRes?.data?.exams || [],
    };
  }, []);

  const {
    data: catalogueData,
    loading: loadingCatalogue,
    error: catalogueError,
    refetch: loadCatalogue,
  } = useCachedQuery("practice:catalogue", fetchCatalogue, {
    staleTime: 120000,
    fallbackError: "Could not load practice catalogue. Please retry.",
  });

  const blueprints = catalogueData?.blueprints || [];
  const subjects = catalogueData?.subjects || [];
  const exams = catalogueData?.exams || [];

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
        if (prev.length === 1) return prev;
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
    setActionError("");
    setBusyId(key);
    try {
      const genRes = await testApi.generateAuto(payload);
      const testId = genRes.data.test._id;
      const startRes = await testApi.startAttempt({ testId, platform: "WEB" });
      navigate(`/test/${startRes.data.attempt._id}`, {
        state: { attempt: startRes.data.attempt, test: startRes.data.test },
      });
    } catch (err) {
      const msg = getErrorMessage(err, "Could not generate test");
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyId("");
    }
  };

  const handleNextStep = () => {
    setActionError("");
    if (step === 2 && domain === "ACADEMIC" && !subjectId && !examId) {
      setActionError("Please select a Target Exam or a Subject before continuing.");
      return;
    }
    if (step === 2 && domain === "NON_ACADEMIC" && !categorySlug.trim()) {
      setActionError("Please enter a quiz category slug.");
      return;
    }
    setStep((s) => Math.min(4, s + 1));
  };

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (domain === "ACADEMIC" && !subjectId && !examId) {
      setActionError("Please select a Target Exam or a Subject first.");
      setStep(2);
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
            categorySlug: categorySlug.trim(),
            questionCount: Number(questionCount),
          };
    launchGeneratedTest(payload, "custom");
  };

  const selectedExamName = exams.find((e) => e._id === examId)?.name || "All Exams";
  const selectedSubjectName = subjects.find((s) => s._id === subjectId)?.name || "All Subjects";
  const selectedChapterName =
    chapters.find((c) => c._id === chapterId)?.title ||
    chapters.find((c) => c._id === chapterId)?.name ||
    "All Chapters";

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
            Practice &amp; Mock Tests
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Launch an official exam blueprint or build a custom practice set in 4 quick steps.
          </p>
        </div>

        <Segmented
          options={LANGUAGE_OPTIONS}
          value={language}
          onChange={setLanguage}
        />
      </div>

      <Tabs
        options={[
          { value: "blueprints", label: "Exam Blueprints" },
          { value: "custom", label: "Custom Practice Builder" },
        ]}
        value={tab}
        onChange={setTab}
        className="w-full sm:w-auto"
      />

      {catalogueError && (
        <ErrorState
          title="Could not load practice catalogue"
          description={catalogueError}
          onRetry={loadCatalogue}
        />
      )}

      {actionError && (
        <div
          role="alert"
          className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger"
        >
          {actionError}
        </div>
      )}

      {tab === "blueprints" ? (
        loadingCatalogue ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Card key={n} className="space-y-4">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-11 w-full rounded-xl" />
              </Card>
            ))}
          </div>
        ) : blueprints.length === 0 ? (
          <Card>
            <EmptyState
              icon={<LayersIcon className="h-7 w-7" />}
              title="No blueprints available yet"
              description="Try the Custom Practice Builder to generate a tailored mock test right away."
              action={
                <Button variant="primary" size="sm" onClick={() => setTab("custom")}>
                  Open Custom Builder
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {blueprints.map((bp) => {
              const tint = getBlueprintTint(bp);
              return (
                <Card
                  key={bp._id}
                  className={`flex flex-col justify-between border-t-4 ${tint.border} transition-shadow hover:shadow-md`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone={tint.tone}>{bp.domain}</Badge>
                      {bp.term && <Badge tone="warning">{bp.term}</Badge>}
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-fg">{bp.title}</h2>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium text-fg-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <ClockIcon className="h-4 w-4 text-fg-subtle" />
                        {formatDuration(bp.durationSeconds)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <LayersIcon className="h-4 w-4 text-fg-subtle" />
                        {bp.sections?.length || 0} sections
                      </span>
                      <span className="font-bold text-fg">{bp.totalMarks} Marks</span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    className="mt-5 w-full"
                    loading={busyId === bp._id}
                    leftIcon={<PlayIcon className="h-4 w-4" />}
                    onClick={() =>
                      launchGeneratedTest({ blueprintId: bp._id, language }, bp._id)
                    }
                  >
                    {busyId === bp._id
                      ? "Generating..."
                      : `Start (${language === "ALL" ? "EN+BN" : language})`}
                  </Button>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        <form onSubmit={handleCustomSubmit} className="max-w-3xl space-y-5">
          {/* Stepper Indicator */}
          <nav aria-label="Custom practice steps" className="grid grid-cols-4 gap-2">
            {STEPS.map((s) => {
              const isActive = step === s.num;
              const isDone = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => {
                    if (s.num <= step) setStep(s.num);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-xs font-bold transition-colors ${
                    isActive
                      ? "border-primary bg-primary text-primary-fg shadow-xs"
                      : isDone
                      ? "border-success/40 bg-success-soft text-success cursor-pointer"
                      : "border-border bg-surface text-fg-muted"
                  }`}
                >
                  {isDone ? (
                    <CheckCircleIcon className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <span className="font-mono">{s.num}.</span>
                  )}
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </nav>

          <Card className="space-y-5">
            {/* Step 1: Domain & Language */}
            {step === 1 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-fg">1. Choose Domain &amp; Language</h2>
                  <p className="text-xs text-fg-muted">
                    Pick Academic for syllabus-mapped prep or Non-Academic for fun trivia.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <PopupSelect
                    label="Domain"
                    value={domain}
                    onChange={setDomain}
                    options={DOMAIN_OPTIONS}
                  />

                  <Field label="Question Language">
                    <Segmented
                      options={LANGUAGE_OPTIONS}
                      value={language}
                      onChange={setLanguage}
                      className="w-full"
                    />
                  </Field>
                </div>
              </div>
            )}

            {/* Step 2: Scope (Exam / Subject / Chapter or Category) */}
            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-fg">
                    2. {domain === "ACADEMIC" ? "Select Exam, Subject & Chapter" : "Pick Fun Quiz Category"}
                  </h2>
                  <p className="text-xs text-fg-muted">
                    {domain === "ACADEMIC"
                      ? "Choose at least a Target Exam or a Subject."
                      : "Enter a category slug like pop-culture-fun, marvel-comics, or anime."}
                  </p>
                </div>

                {domain === "ACADEMIC" ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <PopupSelect
                      label="Target Exam"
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

                    <div className="sm:col-span-2">
                      <PopupSelect
                        label="Chapter (Optional)"
                        value={chapterId}
                        onChange={setChapterId}
                        options={chapterOptions}
                        placeholder={subjectId ? "All Chapters" : "Select subject first"}
                        disabled={!subjectId}
                        searchable
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {FUN_CATEGORIES.map((cat) => {
                        const active = categorySlug === cat.value;
                        return (
                          <button
                            key={cat.value}
                            type="button"
                            onClick={() => setCategorySlug(cat.value)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors active:scale-95 ${
                              active
                                ? "border-primary bg-primary text-white"
                                : "border-line bg-surface-2 text-fg hover:border-primary/50"
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                    <Field label="Category Slug (or custom)" htmlFor="fun-category-slug">
                      <Input
                        id="fun-category-slug"
                        type="text"
                        required
                        value={categorySlug}
                        onChange={(e) => setCategorySlug(e.target.value)}
                        placeholder="marvel-studios, pop-culture-fun, anime"
                      />
                    </Field>
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Format & Question Count */}
            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-base font-bold text-fg">3. Question Format &amp; Count</h2>
                  <p className="text-xs text-fg-muted">
                    Set how many questions you want and which question types to include.
                  </p>
                </div>

                <Field label="Number of Questions" htmlFor="practice-q-count">
                  <Input
                    id="practice-q-count"
                    type="number"
                    min={1}
                    max={100}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(e.target.value)}
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_COUNTS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setQuestionCount(n)}
                        className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                          Number(questionCount) === n
                            ? "bg-primary text-primary-fg"
                            : "bg-surface-2 text-fg-muted hover:text-fg"
                        }`}
                      >
                        {n} Qs
                      </button>
                    ))}
                  </div>
                </Field>

                {domain === "ACADEMIC" && (
                  <>
                    <div className="space-y-3 rounded-2xl border border-border bg-surface-2/60 p-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-fg">
                          Question Format &amp; Types
                        </p>
                        <p className="text-[11px] text-fg-muted">
                          Broad / Written questions are OFF by default for fast objective practice.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {FORMAT_PRESETS.map((preset) => (
                          <button
                            key={preset.key}
                            type="button"
                            onClick={() => setSelectedTypes(preset.types)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                              activePresetKey === preset.key
                                ? "border-brand bg-brand text-brand-fg"
                                : "border-border bg-surface text-fg-muted hover:border-primary/40"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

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
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                                active
                                  ? isSubj
                                    ? "border-warning bg-warning-soft text-warning"
                                    : "border-primary bg-primary-soft text-primary"
                                  : "border-border bg-surface text-fg-muted hover:bg-surface-2"
                              }`}
                            >
                              {active ? "✓ " : "+ "}
                              {chip.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Checkbox
                      checked={isPyq}
                      onChange={setIsPyq}
                      label="Previous Year Questions (PYQ) only"
                    />
                  </>
                )}
              </div>
            )}

            {/* Step 4: Review & Launch */}
            {step === 4 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-fg">4. Review &amp; Start Test</h2>
                  <p className="text-xs text-fg-muted">
                    Double-check your test configuration before starting the timer.
                  </p>
                </div>

                <dl className="grid gap-3 rounded-2xl border border-border bg-surface-2/60 p-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold text-fg-muted">Domain</dt>
                    <dd className="font-bold text-fg">
                      {domain === "ACADEMIC" ? "Academic" : "Fun Quiz / Trivia"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-fg-muted">Language</dt>
                    <dd className="font-bold text-fg">
                      {language === "ALL" ? "Both (EN + BN)" : language === "BN" ? "বাংলা (BN)" : "English (EN)"}
                    </dd>
                  </div>
                  {domain === "ACADEMIC" ? (
                    <>
                      <div>
                        <dt className="text-xs font-semibold text-fg-muted">Target Exam</dt>
                        <dd className="font-bold text-fg">{selectedExamName}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-fg-muted">Subject / Chapter</dt>
                        <dd className="font-bold text-fg">
                          {selectedSubjectName} • {selectedChapterName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-fg-muted">Question Types</dt>
                        <dd className="font-bold text-fg">
                          {selectedTypes.length} types{isPyq ? " • PYQ only" : ""}
                        </dd>
                      </div>
                    </>
                  ) : (
                    <div>
                      <dt className="text-xs font-semibold text-fg-muted">Category</dt>
                      <dd className="font-bold text-fg">{categorySlug}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-xs font-semibold text-fg-muted">Question Count</dt>
                    <dd className="font-bold text-fg">{questionCount} Questions</dd>
                  </div>
                </dl>
              </div>
            )}

            {/* Step Navigation Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
              {step > 1 ? (
                <Button
                  type="button"
                  variant="secondary"
                  leftIcon={<ChevronLeftIcon className="h-4 w-4" />}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                >
                  Back
                </Button>
              ) : (
                <span />
              )}

              {step < 4 ? (
                <Button
                  type="button"
                  variant="primary"
                  rightIcon={<ArrowRightIcon className="h-4 w-4" />}
                  onClick={handleNextStep}
                >
                  Next
                </Button>
              ) : (
                <Button
                  type="submit"
                  variant="primary"
                  loading={busyId === "custom"}
                  leftIcon={<SparklesIcon className="h-4 w-4" />}
                >
                  {busyId === "custom" ? "Generating Test..." : "Generate & Start Test"}
                </Button>
              )}
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}
