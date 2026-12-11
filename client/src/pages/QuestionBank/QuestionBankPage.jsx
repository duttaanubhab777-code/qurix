import { useEffect, useMemo, useState } from "react";
import { useDebounce } from "../../hooks/useDebounce.js";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import MathText from "../../components/common/MathText.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import { SearchIcon, FilterIcon } from "../../components/ui/Icons.jsx";

const DIFFICULTY_OPTIONS = [
  { value: "", label: "All Difficulties" },
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

const LANGUAGE_OPTIONS = [
  { value: "", label: "All (EN/BN)" },
  { value: "EN", label: "English (EN)" },
  { value: "BN", label: "বাংলা (BN)" },
];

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

  const subjectOptions = useMemo(
    () => [
      { value: "", label: "All Subjects" },
      ...subjects.map((s) => ({ value: s._id, label: s.name, sublabel: s.code })),
    ],
    [subjects]
  );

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

  const debouncedSearch = useDebounce(filters.search, 350);

  useEffect(() => {
    fetchQuestions();
  }, [filters.subjectId, filters.difficulty, filters.language, filters.isPyq, debouncedSearch]);

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1A4A]">
          Question Bank
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Explore approved questions with KaTeX math rendering, diagrams, EN/BN filters, and PYQ tags.
        </p>
      </div>

      <div className="grid gap-3 rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            onKeyDown={(e) => e.key === "Enter" && fetchQuestions()}
            placeholder="Search questions or tags..."
            className="w-full rounded-2xl border border-slate-300 bg-white pl-10 pr-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
          />
        </div>

        <PopupSelect
          value={filters.subjectId}
          onChange={(val) => setFilters((f) => ({ ...f, subjectId: val }))}
          options={subjectOptions}
          placeholder="All Subjects"
          searchable
        />

        <PopupSelect
          value={filters.difficulty}
          onChange={(val) => setFilters((f) => ({ ...f, difficulty: val }))}
          options={DIFFICULTY_OPTIONS}
          placeholder="Difficulty"
        />

        <div className="flex gap-2">
          <PopupSelect
            className="flex-1"
            value={filters.language}
            onChange={(val) => setFilters((f) => ({ ...f, language: val }))}
            options={LANGUAGE_OPTIONS}
            placeholder="EN/BN"
          />
          <button
            type="button"
            onClick={fetchQuestions}
            className="inline-flex items-center justify-center rounded-2xl bg-[#0B1A4A] px-3.5 text-white hover:bg-blue-900 transition-colors"
            aria-label="Apply filters"
          >
            <FilterIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Loading questions...
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No approved questions matched your filters.
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q) => (
            <div
              key={q._id}
              className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-3.5"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="rounded-full bg-blue-50 px-3 py-0.5 text-blue-700">
                  {q.type}
                </span>
                <span
                  className={`rounded-full px-3 py-0.5 ${
                    q.difficulty === "HARD"
                      ? "bg-red-50 text-red-700"
                      : q.difficulty === "MEDIUM"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {q.difficulty}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-0.5 text-slate-700">
                  {q.language}
                </span>
                {q.subjectId?.name && (
                  <span className="text-slate-600 font-semibold">{q.subjectId.name}</span>
                )}
                {q.chapterId?.title && (
                  <span className="text-slate-400 font-medium">• {q.chapterId.title}</span>
                )}
                {q.source?.isPyq && (
                  <span className="rounded-full bg-purple-50 px-3 py-0.5 text-purple-700">
                    PYQ {q.source.examCode || ""} {q.source.year || ""}
                  </span>
                )}
              </div>

              {q.content?.text && (
                <div className="text-base text-slate-900 leading-relaxed">
                  <MathText text={q.content.text} />
                </div>
              )}

              {q.content?.assets?.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {q.content.assets.map((asset, i) => (
                    <img
                      key={asset.publicId || i}
                      src={asset.secureUrl || asset.url}
                      alt={asset.altText || `Question diagram ${i + 1}`}
                      className="max-h-56 rounded-2xl border border-slate-200 object-contain bg-slate-50"
                    />
                  ))}
                </div>
              )}

              {q.options?.length > 0 && (
                <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
                  {q.options.map((opt) => (
                    <div
                      key={opt.key}
                      className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[15px]"
                    >
                      <div className="flex items-start gap-2">
                        <span className="font-bold text-[#0B1A4A]">{opt.key}.</span>
                        {opt.content?.text && <MathText text={opt.content.text} />}
                      </div>
                      {opt.content?.assets?.length > 0 && (
                        <div className="flex flex-wrap gap-2 pl-5">
                          {opt.content.assets.map((asset, idx) => (
                            <img
                              key={asset.publicId || idx}
                              src={asset.secureUrl || asset.url}
                              alt={asset.altText || `Option ${opt.key}`}
                              className="max-h-32 rounded-xl border border-slate-200 object-contain bg-white"
                            />
                          ))}
                        </div>
                      )}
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
