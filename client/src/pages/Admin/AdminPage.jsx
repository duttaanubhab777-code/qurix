import { useEffect, useState } from "react";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import { testApi } from "../../services/test.api.js";
import { resultApi } from "../../services/result.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { formatDateIST, getErrorMessage } from "../../utils/format.js";
import MathText from "../../components/common/MathText.jsx";
import {
  PlusIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClipboardCheckIcon,
  ShieldCheckIcon,
  AlertTriangleIcon,
  ClockIcon,
  LayersIcon,
} from "../../components/ui/Icons.jsx";

const QUESTION_TYPES = [
  "SINGLE_CORRECT",
  "MULTIPLE_CORRECT",
  "NUMERICAL",
  "TRUE_FALSE",
  "SHORT_ANSWER",
  "LONG_ANSWER",
];

const DIFFICULTIES = ["EASY", "MEDIUM", "HARD"];

const LATEX_SNIPPETS = [
  { label: "Inline $x$", code: " $x$ " },
  { label: "a/b", code: " $\\frac{a}{b}$ " },
  { label: "x^2", code: " $x^{2}$ " },
  { label: "E_n", code: " $E_{n}$ " },
  { label: "sqrt", code: " $\\sqrt{x}$ " },
  { label: "int", code: " $\\int_{a}^{b} f(x)\\,dx$ " },
  { label: "sum", code: " $\\sum_{i=1}^{n}$ " },
  { label: "theta", code: " $\\theta$ " },
];

const initialOptions = [
  { key: "A", text: "" },
  { key: "B", text: "" },
  { key: "C", text: "" },
  { key: "D", text: "" },
];

export default function AdminPage() {
  const [tab, setTab] = useState("create"); // create | ocr | review | grading
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [notice, setNotice] = useState({ type: "", text: "" });

  // Create Question Form
  const [domain, setDomain] = useState("ACADEMIC");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [categorySlug, setCategorySlug] = useState("pop-culture-fun");
  const [type, setType] = useState("SINGLE_CORRECT");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [language, setLanguage] = useState("EN");
  const [stemText, setStemText] = useState("");
  const [options, setOptions] = useState(initialOptions);
  const [correctOptions, setCorrectOptions] = useState(["A"]);
  const [numericalValue, setNumericalValue] = useState("");
  const [allowDecimal, setAllowDecimal] = useState(false);
  const [solutionText, setSolutionText] = useState("");
  const [positiveMarks, setPositiveMarks] = useState(4);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // OCR Bulk Import
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState(null);

  // Review Queue
  const [reviewList, setReviewList] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);

  // Manual Grading Queue
  const [pendingList, setPendingList] = useState([]);
  const [gradingLoading, setGradingLoading] = useState(false);
  const [activeGrading, setActiveGrading] = useState(null);
  const [marksDraft, setMarksDraft] = useState({});

  useEffect(() => {
    catalogueApi
      .listSubjects({ isActive: true, limit: 50 })
      .then((res) => setSubjects(res?.data?.subjects || []))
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

  const loadReviewQueue = () => {
    setReviewLoading(true);
    questionApi
      .list({ status: "DRAFT", limit: 30 })
      .then((res) => setReviewList(res?.data?.questions || []))
      .catch((err) => setNotice({ type: "error", text: getErrorMessage(err) }))
      .finally(() => setReviewLoading(false));
  };

  const loadPendingGrading = () => {
    setGradingLoading(true);
    testApi
      .listPendingGrading({ limit: 30 })
      .then((res) => setPendingList(res?.data?.pendingResults || res?.data?.items || []))
      .catch((err) => setNotice({ type: "error", text: getErrorMessage(err) }))
      .finally(() => setGradingLoading(false));
  };

  useEffect(() => {
    if (tab === "review") loadReviewQueue();
    if (tab === "grading") loadPendingGrading();
  }, [tab]);

  const toggleCorrectKey = (key) => {
    if (type === "MULTIPLE_CORRECT") {
      setCorrectOptions((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
    } else {
      setCorrectOptions([key]);
    }
  };

  const handleOcrFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice({ type: "", text: "" });
    setOcrLoading(true);
    setOcrResult(null);
    try {
      const res = await uploadApi.parseOcrDocument(file);
      setOcrResult(res?.data || null);
      setNotice({
        type: "success",
        text: `Extracted ${res?.data?.candidateCount || 0} candidate questions from ${file.name}.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "OCR extraction failed") });
    } finally {
      setOcrLoading(false);
    }
  };

  const loadCandidateIntoCreator = (cand) => {
    setType(cand.type || "SINGLE_CORRECT");
    setStemText(cand.stem || "");
    if (cand.options?.length >= 2) {
      const filled = ["A", "B", "C", "D"].map((k) => {
        const found = cand.options.find((o) => o.key === k);
        return { key: k, text: found?.text || "" };
      });
      setOptions(filled);
    }
    setTab("create");
    setNotice({ type: "success", text: "Loaded OCR draft into Question Creator. Review and save." });
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });
    setSubmitting(true);

    try {
      const isObj =
        type === "SINGLE_CORRECT" ||
        type === "MULTIPLE_CORRECT" ||
        type === "TRUE_FALSE";

      const formattedOptions =
        type === "TRUE_FALSE"
          ? [
              { key: "A", content: { text: "True", assets: [] } },
              { key: "B", content: { text: "False", assets: [] } },
            ]
          : isObj
            ? options
                .filter((o) => o.text.trim())
                .map((o) => ({ key: o.key, content: { text: o.text.trim(), assets: [] } }))
            : [];

      const payload = {
        domain,
        ...(domain === "ACADEMIC" ? { subjectId, chapterId } : { categorySlug }),
        type,
        difficulty,
        language,
        content: { text: stemText.trim(), assets: [] },
        options: formattedOptions,
        answer: {
          correctOptions: isObj ? correctOptions : [],
          ...(type === "NUMERICAL" ? { numericalValue: Number(numericalValue) } : {}),
        },
        ...(type === "NUMERICAL"
          ? {
              numericConfig: {
                allowDecimal,
                decimalPlaces: allowDecimal ? 2 : 0,
                allowNegative: true,
              },
            }
          : {}),
        solution: {
          hint: "",
          content: { text: solutionText.trim(), assets: [] },
        },
        marks: {
          positive: Number(positiveMarks),
          negative: Number(negativeMarks),
          partial: 0,
        },
      };

      const res = await questionApi.create(payload);
      setNotice({
        type: "success",
        text: `Question created (${res?.data?.question?.status || "SAVED"}).`,
      });
      setStemText("");
      setSolutionText("");
      setOptions(initialOptions);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not create question") });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewDecision = async (questionId, status) => {
    setNotice({ type: "", text: "" });
    try {
      await questionApi.review(questionId, { status });
      setReviewList((prev) => prev.filter((q) => q._id !== questionId));
      setNotice({ type: "success", text: `Question marked ${status}.` });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Review update failed") });
    }
  };

  const openGradingDetail = async (resultItem) => {
    setNotice({ type: "", text: "" });
    try {
      const res = await resultApi.getById(resultItem._id);
      const pendingQs = (res?.data?.reviewItems || []).filter(
        (q) => q.type === "SHORT_ANSWER" || q.type === "LONG_ANSWER"
      );
      const initMarks = {};
      for (const q of pendingQs) {
        initMarks[q.questionId] = q.studentResponse?.manualMarksAwarded ?? 0;
      }
      setMarksDraft(initMarks);
      setActiveGrading({
        resultItem,
        attemptId: resultItem.attemptId,
        questions: pendingQs,
      });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not inspect attempt") });
    }
  };

  const submitManualGrades = async () => {
    if (!activeGrading) return;
    setNotice({ type: "", text: "" });
    try {
      const grades = activeGrading.questions.map((q) => ({
        questionId: q.questionId,
        manualMarksAwarded: Number(marksDraft[q.questionId] ?? 0),
      }));
      await testApi.gradeManual(activeGrading.attemptId, grades);
      setNotice({ type: "success", text: "Manual grades saved and student result updated." });
      setActiveGrading(null);
      loadPendingGrading();
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not save grades") });
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B1A4A] text-white">
            <ShieldCheckIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#0B1A4A]">Admin &amp; Reviewer Console</h1>
            <p className="text-xs text-slate-600">
              Create LaTeX questions, import PDF/Image OCR, approve drafts, and grade board sheets.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { key: "create", label: "Create", icon: PlusIcon },
            { key: "ocr", label: "OCR Import", icon: LayersIcon },
            { key: "review", label: "Review", icon: CheckCircleIcon },
            { key: "grading", label: "Grading", icon: ClipboardCheckIcon },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  tab === t.key
                    ? "bg-[#0B1A4A] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice.text && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-sm ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.type === "error" ? (
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircleIcon className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: CREATE QUESTION */}
      {tab === "create" && (
        <form
          onSubmit={handleCreateQuestion}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">Domain</label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="ACADEMIC">Academic</option>
                <option value="NON_ACADEMIC">Non-Academic (Fun Quiz)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Question Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="EN">EN</option>
                  <option value="BN">BN</option>
                </select>
              </div>
            </div>
          </div>

          {domain === "ACADEMIC" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">Subject</label>
                <select
                  required
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Subject</option>
                  {subjects.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">Chapter</label>
                <select
                  required
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Chapter</option>
                  {chapters.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.title || c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700">Fun Category Slug</label>
              <input
                type="text"
                required
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="mt-1 w-full max-w-sm rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          {/* 1-Tap LaTeX Formula Toolbar */}
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Quick LaTeX Insert
            </p>
            <div className="flex flex-wrap gap-1.5">
              {LATEX_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setStemText((prev) => prev + s.code)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-[#0B1A4A] hover:border-blue-400 hover:bg-blue-50"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Question Text + Live KaTeX Preview */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Question Text (Supports $LaTeX$ and $$Block$$)
              </label>
              <textarea
                required
                rows={4}
                value={stemText}
                onChange={(e) => setStemText(e.target.value)}
                placeholder="e.g. Find the energy of an electron in the $n=2$ orbit of Hydrogen: $E_n = -\frac{13.6}{n^2}\text{ eV}$."
                className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">Live KaTeX Preview</p>
              <div className="mt-2 text-sm text-slate-800">
                <MathText text={stemText || "Preview appears here as you type..."} />
              </div>
            </div>
          </div>

          {/* Options / Numerical Config */}
          {(type === "SINGLE_CORRECT" || type === "MULTIPLE_CORRECT") && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-slate-700">
                Options (Click badge to mark correct)
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {options.map((opt, idx) => {
                  const isCorrect = correctOptions.includes(opt.key);
                  return (
                    <div key={opt.key} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleCorrectKey(opt.key)}
                        className={`h-9 w-9 shrink-0 rounded-lg text-xs font-bold ${
                          isCorrect
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {opt.key}
                      </button>
                      <input
                        type="text"
                        required
                        value={opt.text}
                        onChange={(e) =>
                          setOptions((prev) =>
                            prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o))
                          )
                        }
                        placeholder={`Option ${opt.key}`}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {type === "NUMERICAL" && (
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Correct Numerical Value
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={numericalValue}
                  onChange={(e) => setNumericalValue(e.target.value)}
                  className="mt-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pb-2">
                <input
                  type="checkbox"
                  checked={allowDecimal}
                  onChange={(e) => setAllowDecimal(e.target.checked)}
                />
                Allow Decimal Input
              </label>
            </div>
          )}

          {/* Marks + Model Solution */}
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-bold text-slate-700">Positive Marks</label>
              <input
                type="number"
                min={0}
                value={positiveMarks}
                onChange={(e) => setPositiveMarks(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Negative Marks</label>
              <input
                type="number"
                min={0}
                step="0.25"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700">Model Solution</label>
              <input
                type="text"
                value={solutionText}
                onChange={(e) => setSolutionText(e.target.value)}
                placeholder="Step-by-step explanation (supports $LaTeX$)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <PlusIcon className="h-4 w-4" />
              <span>{submitting ? "Saving..." : "Save Question"}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: BULK PDF / IMAGE OCR IMPORT */}
      {tab === "ocr" && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div>
            <h2 className="text-base font-bold text-[#0B1A4A]">Bulk PDF / Image OCR Review</h2>
            <p className="text-xs text-slate-600">
              Upload a question paper PDF or photo. Qurix extracts candidate questions so you can review and save them cleanly.
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center hover:border-blue-400">
            <LayersIcon className="h-8 w-8 text-blue-600" />
            <span className="mt-2 text-sm font-semibold text-[#0B1A4A]">
              {ocrLoading ? "Extracting text via OCR..." : "Select PDF or Image (max 15 MB)"}
            </span>
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              disabled={ocrLoading}
              onChange={handleOcrFileChange}
              className="hidden"
            />
          </label>

          {ocrResult?.candidates?.length > 0 && (
            <div className="space-y-3 pt-2">
              <p className="text-xs font-bold uppercase text-slate-500">
                Extracted Candidates ({ocrResult.candidates.length})
              </p>
              {ocrResult.candidates.map((cand) => (
                <div
                  key={cand.index}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex-1 min-w-[200px]">
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                      #{cand.index} • {cand.type}
                    </span>
                    <div className="mt-1.5 text-sm text-slate-900">
                      <MathText text={cand.stem} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadCandidateIntoCreator(cand)}
                    className="rounded-xl bg-[#0B1A4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Load into Creator
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REVIEW QUEUE */}
      {tab === "review" && (
        <div className="space-y-3">
          {reviewLoading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-white border border-slate-200" />
          ) : reviewList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No draft questions waiting for review.
            </div>
          ) : (
            reviewList.map((q) => (
              <div
                key={q._id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex-1 min-w-[220px]">
                  <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700">{q.type}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                      {q.difficulty}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                      {q.language}
                    </span>
                  </div>
                  <div className="mt-2 text-sm text-slate-900">
                    <MathText text={q.content?.text || ""} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(q._id, "APPROVED")}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(q._id, "REJECTED")}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <XCircleIcon className="h-4 w-4" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: MANUAL GRADING */}
      {tab === "grading" && (
        <div className="space-y-4">
          {activeGrading ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#0B1A4A]">
                    Grading: {activeGrading.resultItem.testId?.title}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Student: {activeGrading.resultItem.userId?.fullName || "Student"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveGrading(null)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600"
                >
                  Back to Queue
                </button>
              </div>

              {activeGrading.questions.map((q, idx) => (
                <div
                  key={q.questionId}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="text-sm font-semibold text-slate-900">
                    Q{idx + 1}. <MathText text={q.content?.text || ""} />
                  </div>
                  <div className="rounded-lg bg-white p-3 text-xs text-slate-700 border border-slate-200">
                    <p className="font-bold text-slate-500">Student Written Answer:</p>
                    <p className="mt-1 whitespace-pre-wrap">
                      {q.studentResponse?.textAnswer || "No typed answer."}
                    </p>
                    {q.studentResponse?.answerSheetUrls?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {q.studentResponse.answerSheetUrls.map((url, i) => (
                          <img
                            key={i}
                            src={url}
                            alt={`Sheet ${i + 1}`}
                            className="h-36 rounded-lg border border-slate-200 object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-[#0B1A4A]">
                      Award Marks (Max {q.marks?.positive ?? 5}):
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={q.marks?.positive ?? 20}
                      step="0.5"
                      value={marksDraft[q.questionId] ?? 0}
                      onChange={(e) =>
                        setMarksDraft((prev) => ({
                          ...prev,
                          [q.questionId]: e.target.value,
                        }))
                      }
                      className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold"
                    />
                  </div>
                </div>
              ))}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={submitManualGrades}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Finalize Grades
                </button>
              </div>
            </div>
          ) : gradingLoading ? (
            <div className="h-32 animate-pulse rounded-2xl bg-white border border-slate-200" />
          ) : pendingList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No subjective attempts pending manual grading.
            </div>
          ) : (
            pendingList.map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <p className="text-sm font-bold text-[#0B1A4A]">
                    {item.testId?.title || "Subjective Test"}
                  </p>
                  <p className="text-xs text-slate-600">
                    {item.userId?.fullName || "Student"} (@{item.userId?.username || "user"}) •{" "}
                    {formatDateIST(item.evaluatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 border border-amber-200">
                    <ClockIcon className="h-3.5 w-3.5" />
                    {item.pendingManualCount} Pending
                  </span>
                  <button
                    type="button"
                    onClick={() => openGradingDetail(item)}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Inspect &amp; Grade
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
