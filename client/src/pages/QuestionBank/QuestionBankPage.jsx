import { useEffect, useState } from "react";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import MathText from "../../components/common/MathText.jsx";
import { SearchIcon, FilterIcon } from "../../components/ui/Icons.jsx";

export default function QuestionBankPage() {
  const [subjects, setSubjects] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    subjectId: "",
    difficulty: "",
    language: "",
    search: "",
    isPyq: "",
  });

  useEffect(() => {
    catalogueApi
      .listSubjects({ isActive: true, limit: 50 })
      .then((res) => setSubjects(res?.data?.subjects || []))
      .catch(() => {});
  }, []);

  const fetchQuestions = () => {
    setLoading(true);
    const params = { limit: 30 };
    if (filters.subjectId) params.subjectId = filters.subjectId;
    if (filters.difficulty) params.difficulty = filters.difficulty;
    if (filters.language) params.language = filters.language;
    if (filters.search.trim()) params.search = filters.search.trim();
    if (filters.isPyq === "true") params.isPyq = true;

    questionApi
      .list(params)
      .then((res) => setQuestions(res?.data?.questions || []))
      .catch(() => setQuestions([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchQuestions();
  }, [filters.subjectId, filters.difficulty, filters.language, filters.isPyq]);

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-bold text-[#0B1A4A]">Question Bank</h1>
        <p className="text-sm text-slate-600">
          Explore approved questions with KaTeX math rendering, EN/BN filters, and PYQ tags.
        </p>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            onKeyDown={(e) => e.key === "Enter" && fetchQuestions()}
            placeholder="Search text or tags... (Enter)"
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <select
          value={filters.subjectId}
          onChange={(e) => setFilters((f) => ({ ...f, subjectId: e.target.value }))}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Subjects</option>
          {subjects.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={filters.difficulty}
          onChange={(e) => setFilters((f) => ({ ...f, difficulty: e.target.value }))}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Difficulties</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>

        <div className="flex gap-2">
          <select
            value={filters.language}
            onChange={(e) => setFilters((f) => ({ ...f, language: e.target.value }))}
            className="flex-1 rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
          >
            <option value="">EN/BN</option>
            <option value="EN">EN</option>
            <option value="BN">BN</option>
          </select>
          <button
            type="button"
            onClick={fetchQuestions}
            className="inline-flex items-center justify-center rounded-xl bg-[#0B1A4A] px-3 text-white hover:bg-blue-900"
            aria-label="Apply filters"
          >
            <FilterIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading questions...
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No approved questions matched your filters.
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q) => (
            <div
              key={q._id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">
                  {q.type}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    q.difficulty === "HARD"
                      ? "bg-red-50 text-red-700"
                      : q.difficulty === "MEDIUM"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {q.difficulty}
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                  {q.language}
                </span>
                {q.subjectId?.name && (
                  <span className="text-slate-500 font-medium">{q.subjectId.name}</span>
                )}
                {q.chapterId?.title && (
                  <span className="text-slate-400 font-normal">• {q.chapterId.title}</span>
                )}
                {q.source?.isPyq && (
                  <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700">
                    PYQ {q.source.examCode || ""} {q.source.year || ""}
                  </span>
                )}
              </div>

              <div className="text-sm sm:text-base text-slate-900 leading-relaxed">
                <MathText text={q.content?.text} />
              </div>

              {q.options?.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2 pt-1">
                  {q.options.map((opt) => (
                    <div
                      key={opt.key}
                      className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm"
                    >
                      <span className="font-bold text-[#0B1A4A]">{opt.key}.</span>
                      <MathText text={opt.content?.text} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
