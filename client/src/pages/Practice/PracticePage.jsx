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
    label: "Academic (JEE / WBJEE / Boards)",
    sublabel: "Syllabus-linked subjects & chapters",
  },
  {
    value: "NON_ACADEMIC",
    label: "Non-Academic (Fun Quiz / Trivia)",
    sublabel: "General knowledge, anime, pop culture",
  },
];

export default function PracticePage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState("blueprints");
  const [blueprints, setBlueprints] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [language, setLanguage] = useState("EN");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  // Custom Practice form
  const [domain, setDomain] = useState("ACADEMIC");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [categorySlug, setCategorySlug] = useState("pop-culture-fun");
  const [questionCount, setQuestionCount] = useState(5);
  const [isPyq, setIsPyq] = useState(false);

  useEffect(() => {
    Promise.all([
      testApi.listBlueprints({ limit: 50 }),
      catalogueApi.listSubjects({ isActive: true, limit: 50 }),
    ])
      .then(([bpRes, subRes]) => {
        setBlueprints(bpRes?.data?.blueprints || []);
        setSubjects(subRes?.data?.subjects || []);
      })
      .catch(() => {});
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

  const subjectOptions = useMemo(
    () =>
      subjects.map((s) => ({
        value: s._id,
        label: s.name,
        sublabel: s.code,
      })),
    [subjects]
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
    if (domain === "ACADEMIC" && !subjectId) {
      setError("Please select a subject first.");
      return;
    }
    const payload =
      domain === "ACADEMIC"
        ? {
            domain: "ACADEMIC",
            testKind: chapterId ? "CHAPTER_WISE" : "FULL_SYLLABUS",
            language,
            subjectIds: subjectId ? [subjectId] : [],
            chapterIds: chapterId ? [chapterId] : [],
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
            Choose an official exam blueprint or build an adaptive custom test (40% Hard / 40% Medium / 20% Easy).
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
          {["EN", "BN"].map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                language === lang
                  ? "bg-[#0B1A4A] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {lang === "EN" ? "English (EN)" : "বাংলা (BN)"}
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
                <span>{busyId === bp._id ? "Generating..." : `Start (${language})`}</span>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <form
          onSubmit={handleCustomSubmit}
          className="max-w-2xl rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-xs space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <PopupSelect
              label="Domain"
              value={domain}
              onChange={setDomain}
              options={DOMAIN_OPTIONS}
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
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>
          </div>

          {domain === "ACADEMIC" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <PopupSelect
                label="Subject"
                value={subjectId}
                onChange={(val) => {
                  setSubjectId(val);
                  setChapterId("");
                }}
                options={subjectOptions}
                placeholder="Choose Subject"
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

              <label className="sm:col-span-2 inline-flex items-center gap-2.5 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isPyq}
                  onChange={(e) => setIsPyq(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Previous Year Questions (PYQ) only</span>
              </label>
            </div>
          ) : (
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
          )}

          <button
            type="submit"
            disabled={busyId === "custom"}
            className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            <SparklesIcon className="w-4 h-4" />
            <span>
              {busyId === "custom" ? "Generating Adaptive Test..." : "Generate & Start Test"}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}
