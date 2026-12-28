import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useDebounce } from "../../hooks/useDebounce.js";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import { funArenaApi } from "../../services/funArena.api.js";
import { useStudentProfile } from "../../hooks/useStudentProfile.js";
import { getErrorMessage } from "../../utils/format.js";
import { PYQ_EXAM_OPTIONS, formatPyqBadgeText, isPyqSource } from "../../utils/pyq.js";
import MathText from "../../components/common/MathText.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Toast from "../../components/ui/Toast.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import DiagramImage from "../../components/ui/DiagramImage.jsx";
import {
  SearchIcon,
  CheckIcon,
  FilterIcon,
  EditIcon,
  TrashIcon,
  PlusIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  EyeIcon,
  EyeOffIcon,
} from "../../components/ui/Icons.jsx";
import "../../styles/RichText.css";

const PAGE_SIZE = 15;

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "APPROVED", label: "Approved" },
  { value: "PENDING_REVIEW", label: "Pending Review" },
  { value: "DRAFT", label: "Draft" },
  { value: "REJECTED", label: "Rejected" },
];

const TYPE_OPTIONS = [
  { value: "", label: "All Types" },
  { value: "SINGLE_CORRECT", label: "Single Correct (MCQ)" },
  { value: "MULTIPLE_CORRECT", label: "Multiple Correct" },
  { value: "INTEGER", label: "Integer" },
  { value: "NUMERICAL", label: "Numerical" },
  { value: "SHORT_ANSWER", label: "Short Answer" },
  { value: "LONG_ANSWER", label: "Long Answer" },
  { value: "ASSERTION_REASON", label: "Assertion-Reason" },
  { value: "TRUE_FALSE", label: "True / False" },
];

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



const STATUS_BADGE = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_REVIEW: "bg-amber-50 text-amber-800 border-amber-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

const DOMAIN_OPTIONS = [
  { value: "", label: "All Domains" },
  { value: "ACADEMIC", label: "Academic" },
  { value: "NON_ACADEMIC", label: "Fun Arenas" },
];

const CLASS_OPTIONS = [
  { value: "", label: "All Classes" },
  { value: "11", label: "Class 11" },
  { value: "12", label: "Class 12" },
];

const EMPTY_FILTERS = {
  domain: "",
  classLevel: "",
  categorySlug: "",
  topicSlug: "",
  subjectId: "",
  chapterId: "",
  type: "",
  status: "",
  difficulty: "",
  language: "",
  search: "",
  isPyq: "",
  examCode: "",
  pyqYear: "",
};

export default function QuestionBankPage() {
  const { isAdmin, user } = useAuth();
  const profile = useStudentProfile();
  const navigate = useNavigate();

  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [exams, setExams] = useState([]);
  const [funArenas, setFunArenas] = useState([]);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moveArenaSlug, setMoveArenaSlug] = useState("");
  const [moveSpotlightSlug, setMoveSpotlightSlug] = useState("");
  const [movingSpotlight, setMovingSpotlight] = useState(false);
  const requestIdRef = useRef(0);
  const [questions, setQuestions] = useState([]);
  const [revealedIds, setRevealedIds] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
    filteredTotal: 0,
    totalInBank: 0,
    hasActiveFilters: false,
  });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  useEffect(() => {
    catalogueApi
      .listSubjects({ isActive: true, limit: 100 })
      .then((res) => setSubjects(res?.data?.subjects || []))
      .catch(() => {});
    catalogueApi
      .listExams({ isActive: true, limit: 100 })
      .then((res) => setExams(res?.data?.exams || []))
      .catch(() => {});
    funArenaApi
      .list({ activeOnly: false })
      .then((res) => setFunArenas(res?.data?.items || res?.data?.arenas || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!filters.subjectId) {
      setChapters([]);
      return;
    }
    catalogueApi
      .listChapters({
        subjectId: filters.subjectId,
        limit: 200,
        ...(filters.classLevel ? { classLevel: filters.classLevel } : {}),
      })
      .then((res) => setChapters(res?.data?.chapters || []))
      .catch(() => setChapters([]));
  }, [filters.subjectId, filters.classLevel]);

  const subjectOptions = useMemo(
    () => [
      { value: "", label: "All Subjects" },
      ...subjects.map((s) => ({ value: s._id, label: s.title || s.name, sublabel: s.code })),
    ],
    [subjects]
  );

  const chapterOptions = useMemo(
    () => [
      { value: "", label: filters.subjectId ? "All Chapters" : "Select Subject First" },
      ...chapters.map((c) => ({ value: c._id, label: c.title })),
    ],
    [chapters, filters.subjectId]
  );

  const pyqExamOptions = useMemo(() => {
    const seen = new Set(PYQ_EXAM_OPTIONS.map((o) => o.value));
    const merged = [...PYQ_EXAM_OPTIONS];
    for (const ex of exams) {
      const code = String(ex?.code || "").trim().toUpperCase();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      merged.push({ value: code, label: ex.name || code });
    }
    return merged;
  }, [exams]);

  const debouncedSearch = useDebounce(filters.search, 350);
  const debouncedPyqYear = useDebounce(filters.pyqYear, 350);

  const updateFilter = (patch) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const arenaOptions = useMemo(
    () => [
      { value: "", label: "All Fun Arenas" },
      ...funArenas.map((a) => ({
        value: a.slug,
        label: a.name,
        sublabel: `${a.questionCount ?? 0} Qs`,
      })),
    ],
    [funArenas]
  );

  const activeArenaForFilter = useMemo(
    () => funArenas.find((a) => a.slug === filters.categorySlug) || null,
    [funArenas, filters.categorySlug]
  );

  const spotlightOptions = useMemo(() => {
    const base = [
      { value: "", label: "All Spotlights" },
      { value: "__unsorted__", label: "Unsorted (no spotlight)" },
    ];
    if (!activeArenaForFilter) return base;
    return [
      ...base,
      ...(activeArenaForFilter.spotlights || []).map((s) => ({
        value: s.slug,
        label: s.title || s.name,
        sublabel: s.year ? `${s.year} • ${s.questionCount ?? 0} Qs` : `${s.questionCount ?? 0} Qs`,
      })),
    ];
  }, [activeArenaForFilter]);

  const moveTargetArena = useMemo(
    () => funArenas.find((a) => a.slug === moveArenaSlug) || null,
    [funArenas, moveArenaSlug]
  );

  const clearFilters = () => {
    setPage(1);
    setFilters(EMPTY_FILTERS);
  };

  const resetToMyDefaults = () => {
    setPage(1);
    const defaultClass = profile.classLevels?.length === 1 ? profile.classLevels[0] : "";
    const defaultLang = profile.language === "BN" ? "BN" : profile.language === "EN" ? "EN" : "";
    setFilters({
      ...EMPTY_FILTERS,
      domain: profile.persona === "FUN_EXPLORER" ? "NON_ACADEMIC" : "",
      classLevel: defaultClass,
      language: defaultLang,
    });
  };

  const toggleSelectQuestion = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openMoveModal = () => {
    const firstSelected = questions.find((q) => selectedIds.has(q._id));
    setMoveArenaSlug(filters.categorySlug || firstSelected?.categorySlug || funArenas[0]?.slug || "");
    setMoveSpotlightSlug("");
    setMoveModalOpen(true);
  };

  const handleBulkMoveSpotlight = async () => {
    if (!moveArenaSlug || selectedIds.size === 0) return;
    setMovingSpotlight(true);
    try {
      const res = await questionApi.bulkAssignSpotlight({
        questionIds: Array.from(selectedIds),
        categorySlug: moveArenaSlug,
        topicSlug: moveSpotlightSlug || "",
      });
      const count = res?.data?.modifiedCount ?? selectedIds.size;
      setNotice({
        type: "success",
        text: `Updated spotlight on ${count} question${count === 1 ? "" : "s"}.`,
      });
      setSelectedIds(new Set());
      setMoveModalOpen(false);
      fetchQuestions();
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not update spotlight") });
    } finally {
      setMovingSpotlight(false);
    }
  };

  const toggleRevealAnswer = (id) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allRevealedOnPage =
    questions.length > 0 && questions.every((q) => revealedIds.has(q._id));

  const toggleRevealAllOnPage = () => {
    if (allRevealedOnPage) {
      setRevealedIds(new Set());
    } else {
      setRevealedIds(new Set(questions.map((q) => q._id)));
    }
  };

  const fetchQuestions = useCallback(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setRevealedIds(new Set());
    const params = { page, limit: PAGE_SIZE, includeAnswer: true };
    if (filters.domain) params.domain = filters.domain;
    if (filters.classLevel) params.classLevel = filters.classLevel;
    if (filters.categorySlug) params.categorySlug = filters.categorySlug;
    if (filters.topicSlug) params.topicSlug = filters.topicSlug;
    if (filters.subjectId) params.subjectId = filters.subjectId;
    if (filters.subjectId && filters.chapterId) params.chapterId = filters.chapterId;
    if (filters.type) params.type = filters.type;
    if (filters.status) params.status = filters.status;
    if (filters.difficulty) params.difficulty = filters.difficulty;
    if (filters.language) params.language = filters.language;
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    const parsedYear = Number(debouncedPyqYear);
    const hasValidYear =
      Boolean(String(debouncedPyqYear || "").trim()) &&
      Number.isInteger(parsedYear) &&
      parsedYear >= 1950 &&
      parsedYear <= 2100;
    if (filters.isPyq === "true" || filters.examCode || hasValidYear) {
      params.isPyq = true;
    }
    if (filters.examCode) params.examCode = filters.examCode;
    if (hasValidYear) params.pyqYear = parsedYear;

    questionApi
      .list(params)
      .then((res) => {
        if (reqId !== requestIdRef.current) return;
        const list = res?.data?.questions || [];
        const meta = res?.meta || {};
        setQuestions(list);
        setPagination({
          page: meta.page ?? page,
          limit: meta.limit ?? PAGE_SIZE,
          total: meta.total ?? list.length,
          totalPages: Math.max(1, meta.totalPages ?? 1),
          hasNextPage: Boolean(meta.hasNextPage),
          hasPrevPage: Boolean(meta.hasPrevPage),
          filteredTotal: meta.filteredTotal ?? meta.total ?? list.length,
          totalInBank: meta.totalInBank ?? meta.total ?? list.length,
          hasActiveFilters: Boolean(meta.hasActiveFilters),
        });
      })
      .catch((err) => {
        if (reqId !== requestIdRef.current) return;
        setQuestions([]);
        setNotice({ type: "error", text: getErrorMessage(err, "Could not load questions") });
      })
      .finally(() => {
        if (reqId === requestIdRef.current) setLoading(false);
      });
  }, [
    page,
    filters.domain,
    filters.classLevel,
    filters.categorySlug,
    filters.topicSlug,
    filters.subjectId,
    filters.chapterId,
    filters.type,
    filters.status,
    filters.difficulty,
    filters.language,
    filters.isPyq,
    filters.examCode,
    debouncedPyqYear,
    debouncedSearch,
  ]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const handlePageChange = (nextPage) => {
    if (nextPage < 1 || nextPage > pagination.totalPages || nextPage === page) return;
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await questionApi.remove(deleteTarget._id);
      setQuestions((prev) => prev.filter((q) => q._id !== deleteTarget._id));
      setPagination((p) => ({
        ...p,
        total: Math.max(0, p.total - 1),
        filteredTotal: Math.max(0, p.filteredTotal - 1),
        totalInBank: Math.max(0, p.totalInBank - 1),
      }));
      setNotice({ type: "success", text: "Question deleted permanently." });
      setDeleteTarget(null);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not delete question") });
    } finally {
      setDeleting(false);
    }
  };

  const startIdx = pagination.filteredTotal === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endIdx = Math.min(pagination.page * pagination.limit, pagination.filteredTotal);

  const visiblePages = useMemo(() => {
    const totalP = pagination.totalPages;
    if (totalP <= 5) return Array.from({ length: totalP }, (_, i) => i + 1);
    const start = Math.max(1, Math.min(page - 2, totalP - 4));
    return Array.from({ length: 5 }, (_, i) => start + i);
  }, [page, pagination.totalPages]);

  return (
    <div className="space-y-5 animate-fade-up">
      <Toast type={notice.type} text={notice.text} onClose={() => setNotice({ type: "", text: "" })} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-fg">
              Question Bank
            </h1>
            <span className="rounded-full bg-primary px-3 py-0.5 text-xs font-extrabold text-white">
              {pagination.totalInBank} Total in Bank
            </span>
            {pagination.hasActiveFilters && (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-extrabold text-emerald-700">
                {pagination.filteredTotal} Matching Filters
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            Browse questions with PYQ exam &amp; year tags; tap Show Answer on any question to reveal its solution.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          icon={PlusIcon}
          onClick={() => navigate("/admin")}
        >
          Add Question
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <PopupSelect
            value={filters.domain}
            onChange={(val) =>
              updateFilter({
                domain: val,
                ...(val === "NON_ACADEMIC"
                  ? { subjectId: "", chapterId: "", classLevel: "" }
                  : { categorySlug: "", topicSlug: "" }),
              })
            }
            options={DOMAIN_OPTIONS}
            placeholder="All Domains"
          />

          {filters.domain === "NON_ACADEMIC" ? (
            <>
              <PopupSelect
                value={filters.categorySlug}
                onChange={(val) => updateFilter({ categorySlug: val, topicSlug: "" })}
                options={arenaOptions}
                placeholder="All Fun Arenas"
                searchable
              />
              <PopupSelect
                value={filters.topicSlug}
                onChange={(val) => updateFilter({ topicSlug: val })}
                options={spotlightOptions}
                placeholder="All Spotlights"
                searchable
              />
            </>
          ) : (
            <PopupSelect
              value={filters.classLevel}
              onChange={(val) => updateFilter({ classLevel: val, chapterId: "" })}
              options={CLASS_OPTIONS}
              placeholder="All Classes"
            />
          )}

          <button
            type="button"
            onClick={resetToMyDefaults}
            className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Reset to my defaults
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => updateFilter({ search: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && fetchQuestions()}
              placeholder="Search questions, topics, or tags..."
              className="w-full rounded-2xl border border-slate-300 bg-white pl-10 pr-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <PopupSelect
            value={filters.subjectId}
            onChange={(val) => updateFilter({ subjectId: val, chapterId: "" })}
            options={subjectOptions}
            placeholder="All Subjects"
            searchable
          />

          <PopupSelect
            value={filters.chapterId}
            onChange={(val) => updateFilter({ chapterId: val })}
            options={chapterOptions}
            placeholder="All Chapters"
            disabled={!filters.subjectId}
            searchable
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <PopupSelect
            value={filters.type}
            onChange={(val) => updateFilter({ type: val })}
            options={TYPE_OPTIONS}
            placeholder="All Types"
          />

          <PopupSelect
            value={filters.status}
            onChange={(val) => updateFilter({ status: val })}
            options={STATUS_OPTIONS}
            placeholder="All Statuses"
          />

          <PopupSelect
            value={filters.difficulty}
            onChange={(val) => updateFilter({ difficulty: val })}
            options={DIFFICULTY_OPTIONS}
            placeholder="Difficulty"
          />

          <PopupSelect
            value={filters.language}
            onChange={(val) => updateFilter({ language: val })}
            options={LANGUAGE_OPTIONS}
            placeholder="EN/BN"
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateFilter(
                  filters.isPyq === "true"
                    ? { isPyq: "", examCode: "", pyqYear: "" }
                    : { isPyq: "true" }
                )
              }
              className={`flex-1 rounded-2xl border px-3 py-3 text-xs font-extrabold transition-all ${
                filters.isPyq === "true"
                  ? "border-purple-600 bg-purple-600 text-white shadow-xs"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="inline-flex items-center gap-1"><span>PYQ Only</span>{filters.isPyq === "true" && <CheckIcon className="h-3.5 w-3.5" />}</span>
            </button>
            <button
              type="button"
              onClick={fetchQuestions}
              className="inline-flex items-center justify-center rounded-2xl bg-[#0B1A4A] px-3.5 py-3 text-white hover:bg-blue-900 transition-colors active:scale-95"
              aria-label="Apply filters"
            >
              <FilterIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Extra PYQ Exam & Year Filters when PYQ Only is enabled */}
        {filters.isPyq === "true" && (
          <div className="grid gap-3 rounded-2xl border border-purple-400/40 bg-purple-500/10 p-3 sm:grid-cols-2">
            <PopupSelect
              value={filters.examCode}
              onChange={(val) => updateFilter({ examCode: val })}
              options={pyqExamOptions}
              placeholder="Filter by PYQ Exam"
            />
            <input
              type="number"
              min={1950}
              max={2100}
              value={filters.pyqYear}
              onChange={(e) => updateFilter({ pyqYear: e.target.value })}
              placeholder="Filter by PYQ Year (e.g. 2024)"
              className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-2.5 text-sm text-fg placeholder:text-subtle outline-none focus:border-purple-500 focus:ring-3 focus:ring-purple-500/20"
            />
          </div>
        )}

        {/* Live Filtered Count & Page Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs font-semibold text-muted">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-surface-2 px-2.5 py-1 text-fg">
              Showing <strong className="font-extrabold">{startIdx}–{endIdx}</strong> of{" "}
              <strong className="font-extrabold text-primary">{pagination.filteredTotal}</strong>{" "}
              {pagination.hasActiveFilters ? "matching questions" : "questions"}
            </span>
            {pagination.hasActiveFilters && (
              <span className="text-muted">
                (out of <strong className="text-fg">{pagination.totalInBank}</strong> total in bank)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && selectedIds.size > 0 && (
              <button
                type="button"
                onClick={openMoveModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-fuchsia-600 px-3 py-1 text-xs font-bold text-white hover:bg-fuchsia-700 transition-colors"
              >
                Move {selectedIds.size} to Spotlight…
              </button>
            )}
            {questions.length > 0 && (
              <button
                type="button"
                onClick={toggleRevealAllOnPage}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                {allRevealedOnPage ? (
                  <>
                    <EyeOffIcon className="h-3.5 w-3.5" />
                    Hide All Answers
                  </>
                ) : (
                  <>
                    <EyeIcon className="h-3.5 w-3.5" />
                    Show All Answers
                  </>
                )}
              </button>
            )}
            {pagination.hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200 transition-colors"
              >
                Clear All Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-slate-200 bg-white py-14 text-sm font-semibold text-slate-500">
          <Spinner className="h-7 w-7 text-blue-600" />
          <span>Loading questions...</span>
        </div>
      ) : questions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-600">No questions matched your filters.</p>
          {pagination.hasActiveFilters && (
            <Button size="sm" variant="outline" onClick={clearFilters}>
              Reset Filters
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {questions.map((q) => {
              const isRevealed = revealedIds.has(q._id);
              const correctKeys = q.answer?.correctOptions || [];
              const hasNumericAnswer =
                (q.type === "NUMERICAL" || q.type === "INTEGER") && Boolean(q.answer);
              const hasSolution =
                q.solution?.content?.text ||
                q.solution?.content?.assets?.length > 0 ||
                q.solution?.hint ||
                q.answer?.textAnswer ||
                q.answer?.modelAnswerText;
              const hasAnyAnswer =
                correctKeys.length > 0 || hasNumericAnswer || Boolean(hasSolution);

              const isPyqQuestion = isPyqSource(q.source);
              const pyqBadgeText = isPyqQuestion ? formatPyqBadgeText(q.source) : "";

              return (
                <div
                  key={q._id}
                  className="cv-auto rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs space-y-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      {isAdmin && q.domain === "NON_ACADEMIC" && (
                        <input
                          type="checkbox"
                          checked={selectedIds.has(q._id)}
                          onChange={() => toggleSelectQuestion(q._id)}
                          aria-label={`Select question ${q._id}`}
                          className="h-4 w-4 rounded border-slate-300 accent-fuchsia-600"
                        />
                      )}
                      <span
                        className={`rounded-full border px-2.5 py-0.5 ${
                          STATUS_BADGE[q.status] || STATUS_BADGE.DRAFT
                        }`}
                      >
                        {q.status}
                      </span>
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
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                        {q.language}
                      </span>
                      {q.marks && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                          +{q.marks.positive ?? 4}/-{q.marks.negative ?? 0}
                        </span>
                      )}
                      {Array.isArray(q.academic?.classLevels) && q.academic.classLevels.length > 0 && (
                        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-700">
                          Class {q.academic.classLevels.join("/")}
                        </span>
                      )}
                      {q.categorySlug && (
                        <span className="rounded-full bg-fuchsia-50 px-2.5 py-0.5 text-fuchsia-700">
                          {q.categorySlug}
                        </span>
                      )}
                      {q.topicSlug && q.domain === "NON_ACADEMIC" && (
                        <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700">
                          {q.topicSlug}
                        </span>
                      )}
                      {q.subjectId?.name && (
                        <span className="text-slate-600 font-semibold">{q.subjectId.name}</span>
                      )}
                      {q.chapterId?.title && (
                        <span className="text-slate-400 font-medium">• {q.chapterId.title}</span>
                      )}
                      {isPyqQuestion && (
                        <span
                          className="rounded-full border border-purple-200 bg-purple-50 px-3 py-0.5 font-extrabold text-purple-800"
                          title={q.source?.reference || pyqBadgeText}
                        >
                          {pyqBadgeText}
                        </span>
                      )}
                      {q.source?.reference && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 font-semibold">
                          Ref: {q.source.reference}
                        </span>
                      )}
                      {q.translationGroupId && (
                        <span
                          className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-cyan-700"
                          title={`Translation group: ${q.translationGroupId}`}
                        >
                          EN/BN Paired
                        </span>
                      )}
                      {Number(q.stats?.attemptCount) > 0 && (
                        <span
                          className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700 tabular-nums"
                          title="Historical student attempts & accuracy"
                        >
                          {Math.round(
                            ((Number(q.stats?.correctCount) || 0) /
                              Number(q.stats.attemptCount)) *
                              100
                          )}
                          % acc ({q.stats.attemptCount})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin?edit=${q._id}`)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 transition-colors active:scale-95"
                      >
                        <EditIcon className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(q)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors active:scale-95"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {q.content?.text && (
                    <div className="q-rich text-[15px] leading-[1.8] text-fg">
                      <MathText text={q.content.text} />
                    </div>
                  )}

                  {q.content?.assets?.length > 0 && (
                    <div className="space-y-3">
                      {q.content.assets.map((asset, idx) => (
                        <DiagramImage
                          key={asset.publicId || idx}
                          src={asset.secureUrl || asset.url}
                          alt={asset.altText || "Question diagram"}
                          variant="full"
                        />
                      ))}
                    </div>
                  )}

                  {q.options?.length > 0 && (
                    <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
                      {q.options.map((opt) => {
                        const isCorrect = isRevealed && correctKeys.includes(opt.key);
                        return (
                          <div
                            key={opt.key}
                            className={`rounded-2xl border px-3.5 py-2.5 text-sm space-y-2 transition-colors ${
                              isCorrect
                                ? "border-emerald-300 bg-emerald-50/70 text-emerald-950"
                                : "border-slate-200 bg-slate-50/70 text-slate-700"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <span className="font-extrabold text-brand">{opt.key}.</span>
                                {opt.content?.text && (
                                  <span className="q-rich">
                                    <MathText text={opt.content.text} />
                                  </span>
                                )}
                              </div>
                              {isCorrect && (
                                <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                              )}
                            </div>
                            {opt.content?.assets?.length > 0 && (
                              <div className="space-y-2 pl-5">
                                {opt.content.assets.map((asset, idx) => (
                                  <DiagramImage
                                    key={asset.publicId || idx}
                                    src={asset.secureUrl || asset.url}
                                    alt={asset.altText || `Option ${opt.key}`}
                                    variant="option"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Per-question Answer Reveal Toggle */}
                  {hasAnyAnswer && (
                    <div className="pt-1 space-y-3">
                      <button
                        type="button"
                        onClick={() => toggleRevealAnswer(q._id)}
                        aria-expanded={isRevealed}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition-all active:scale-95 ${
                          isRevealed
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            : "border-slate-300 bg-slate-50 text-slate-800 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
                        }`}
                      >
                        {isRevealed ? (
                          <>
                            <EyeOffIcon className="h-4 w-4" />
                            <span>Hide Answer</span>
                          </>
                        ) : (
                          <>
                            <EyeIcon className="h-4 w-4" />
                            <span>Show Answer</span>
                          </>
                        )}
                      </button>

                      {isRevealed && (
                        <div className="space-y-3">
                          {correctKeys.length > 0 && (
                            <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                              <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
                              <span>
                                Correct Answer:{" "}
                                {correctKeys.length === 1
                                  ? `Option ${correctKeys[0]}`
                                  : `Options ${correctKeys.join(", ")}`}
                              </span>
                            </div>
                          )}

                          {hasNumericAnswer && (() => {
                            const numVal = q.answer.numericValue ?? q.answer.numericalValue;
                            const rMin = q.answer.numericRange?.min ?? q.answer.rangeMin;
                            const rMax = q.answer.numericRange?.max ?? q.answer.rangeMax;
                            const displayVal =
                              numVal !== null && numVal !== undefined
                                ? String(numVal)
                                : rMin !== null && rMin !== undefined && rMax !== null && rMax !== undefined
                                ? `${rMin} – ${rMax}`
                                : "—";
                            return (
                              <div className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 border border-emerald-200">
                                <span>
                                  Answer: {displayVal}
                                  {q.answer.tolerance ? ` (±${q.answer.tolerance})` : ""}
                                  {q.answer.unit ? ` ${q.answer.unit}` : ""}
                                </span>
                              </div>
                            );
                          })()}

                          {hasSolution && (
                            <div className="rounded-2xl border border-blue-200/80 bg-blue-50/40 p-3.5 space-y-2 text-sm">
                              <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
                                Model Solution
                              </p>
                              {(q.answer?.textAnswer || q.answer?.modelAnswerText) && (
                                <div className="q-rich text-fg">
                                  <MathText text={q.answer.textAnswer || q.answer.modelAnswerText} />
                                </div>
                              )}
                              {q.solution?.content?.text && (
                                <div className="text-slate-700 leading-relaxed">
                                  <MathText text={q.solution.content.text} />
                                </div>
                              )}
                              {q.solution?.content?.assets?.length > 0 && (
                                <div className="space-y-3 pt-1">
                                  {q.solution.content.assets.map((asset, i) => (
                                    <DiagramImage
                                      key={asset.publicId || i}
                                      src={asset.secureUrl || asset.url}
                                      alt={asset.altText || `Solution diagram ${i + 1}`}
                                      variant="full"
                                      className="border-blue-200/90"
                                    />
                                  ))}
                                </div>
                              )}
                              {q.solution?.hint && (
                                <p className="text-xs text-slate-600">
                                  <b>Hint:</b> <MathText text={q.solution.hint} />
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Aggregate Pagination Bar */}
          {pagination.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-xs">
              <Button
                size="sm"
                variant="outline"
                disabled={!pagination.hasPrevPage}
                onClick={() => handlePageChange(page - 1)}
              >
                ← Prev
              </Button>

              <div className="flex items-center gap-1.5">
                {visiblePages.map((pNum) => (
                  <button
                    key={pNum}
                    type="button"
                    onClick={() => handlePageChange(pNum)}
                    className={`h-9 min-w-[36px] rounded-xl px-2.5 text-xs font-extrabold transition-all ${
                      pNum === page
                        ? "bg-[#0B1A4A] text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {pNum}
                  </button>
                ))}
                <span className="ml-2 text-xs font-semibold text-slate-500">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
              </div>

              <Button
                size="sm"
                variant="outline"
                disabled={!pagination.hasNextPage}
                onClick={() => handlePageChange(page + 1)}
              >
                Next →
              </Button>
            </div>
          )}
        </>
      )}

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Question?"
        subtitle="This permanently removes the question and its uploaded images."
        icon={AlertTriangleIcon}
        tone="danger"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={deleting}
              loadingText="Deleting..."
              onClick={handleConfirmDelete}
            >
              Delete Permanently
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 leading-relaxed">
          Are you sure you want to delete this question from{" "}
          <strong className="text-slate-900">{deleteTarget?.subjectId?.name || "the bank"}</strong>?
          Existing student attempts remain intact, but this question will no longer appear in future tests.
        </p>
      </Modal>

      {/* Bulk Move to Spotlight modal */}
      <Modal
        open={moveModalOpen}
        onClose={() => !movingSpotlight && setMoveModalOpen(false)}
        title="Move to Fun Spotlight"
        subtitle={`Assign ${selectedIds.size} selected question${selectedIds.size === 1 ? "" : "s"} to an Arena and Spotlight without changing approval status.`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMoveModalOpen(false)} disabled={movingSpotlight}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={movingSpotlight}
              disabled={!moveArenaSlug}
              onClick={handleBulkMoveSpotlight}
            >
              Apply Spotlight
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <PopupSelect
            label="Fun Arena"
            value={moveArenaSlug}
            onChange={(val) => {
              setMoveArenaSlug(val);
              setMoveSpotlightSlug("");
            }}
            options={funArenas.map((a) => ({ value: a.slug, label: a.name }))}
            placeholder="Select Arena"
          />
          <PopupSelect
            label="Spotlight (leave blank for Unsorted)"
            value={moveSpotlightSlug}
            onChange={setMoveSpotlightSlug}
            options={[
              { value: "", label: "Unsorted (no spotlight)" },
              ...(moveTargetArena?.spotlights || []).map((s) => ({
                value: s.slug,
                label: s.title || s.name,
                sublabel: s.year ? String(s.year) : undefined,
              })),
            ]}
            placeholder="Select Spotlight"
          />
        </div>
      </Modal>
    </div>
  );
}
