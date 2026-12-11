import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { catalogueApi } from "../../services/catalogue.api.js";
import { testApi } from "../../services/test.api.js";
import { formatDuration, getErrorMessage } from "../../utils/format.js";
import {
  PlayIcon,
  SparklesIcon,
  ClockIcon,
  LayersIcon,
  AlertTriangleIcon,
} from "../../components/ui/Icons.jsx";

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
          <h1 className="text-2xl font-bold text-[#0B1A4A]">Practice &amp; Mock Tests</h1>
          <p className="text-sm text-slate-600">
            Choose an official exam blueprint or build an adaptive custom test (40% Hard / 40% Medium / 20% Easy).
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1">
          {["EN", "BN"].map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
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
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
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
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {tab === "blueprints" ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {blueprints.map((bp) => (
            <div
              key={bp._id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-blue-300 transition-all"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                    {bp.domain}
                  </span>
                  {bp.term && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      {bp.term}
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-base font-bold text-slate-900">{bp.title}</h2>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <ClockIcon className="w-3.5 h-3.5 text-slate-400" />
                    {formatDuration(bp.durationSeconds)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <LayersIcon className="w-3.5 h-3.5 text-slate-400" />
                    {bp.sections?.length || 0} sections
                  </span>
                  <span className="font-semibold text-[#0B1A4A]">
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
                className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1A4A] py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60 transition-colors"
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
          className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
                Domain
              </label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              >
                <option value="ACADEMIC">Academic (JEE / WBJEE / Boards)</option>
                <option value="NON_ACADEMIC">Non-Academic (Fun Quiz / Trivia)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
                Number of Questions
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          {domain === "ACADEMIC" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
                  Subject
                </label>
                <select
                  required
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                >
                  <option value="">Select Subject</option>
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
                  Chapter (Optional)
                </label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  disabled={!subjectId}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-100"
                >
                  <option value="">All Chapters</option>
                  {chapters.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.title} {c.term ? `(${c.term})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm text-slate-700">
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
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
                Category Slug
              </label>
              <input
                type="text"
                required
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                placeholder="pop-culture-fun, marvel-comics, anime"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busyId === "custom"}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors"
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
