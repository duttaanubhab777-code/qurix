import { useEffect, useMemo, useState } from "react";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import { testApi } from "../../services/test.api.js";
import { resultApi } from "../../services/result.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { formatDateIST, getErrorMessage } from "../../utils/format.js";
import { convertNaturalMathToLatex } from "../../utils/mathAutoConvert.js";
import MathText from "../../components/common/MathText.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import ImageCropModal from "../../components/ui/ImageCropModal.jsx";
import {
  PlusIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClipboardCheckIcon,
  ShieldCheckIcon,
  AlertTriangleIcon,
  ClockIcon,
  LayersIcon,
  ImageIcon,
  TrashIcon,
  SparklesIcon,
  CloseIcon,
} from "../../components/ui/Icons.jsx";

const DOMAIN_OPTIONS = [
  { value: "ACADEMIC", label: "Academic", sublabel: "JEE, WBJEE, NEET, Boards" },
  { value: "NON_ACADEMIC", label: "Non-Academic (Fun Quiz)", sublabel: "Trivia & general quizzes" },
];

const QUESTION_TYPE_OPTIONS = [
  { value: "SINGLE_CORRECT", label: "Single Correct (MCQ)" },
  { value: "MULTIPLE_CORRECT", label: "Multiple Correct (MSQ)" },
  { value: "NUMERICAL", label: "Numerical Value" },
  { value: "TRUE_FALSE", label: "True / False" },
  { value: "SHORT_ANSWER", label: "Short Answer (Subjective)" },
  { value: "LONG_ANSWER", label: "Long Answer (Broad)" },
];

const DIFFICULTY_OPTIONS = [
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

const LANGUAGE_OPTIONS = [
  { value: "EN", label: "English (EN)" },
  { value: "BN", label: "বাংলা (BN)" },
];

const LATEX_SNIPPETS = [
  { label: "a/b", code: " a/b " },
  { label: "x^2", code: " x^2 " },
  { label: "E_n", code: " E_n " },
  { label: "sqrt()", code: " sqrt(x) " },
  { label: "π", code: " π " },
  { label: "θ", code: " θ " },
  { label: "±", code: " ± " },
  { label: "int", code: " $\\int_{a}^{b} f(x)\\,dx$ " },
  { label: "sum", code: " $\\sum_{i=1}^{n}$ " },
];

const createInitialOptions = () => [
  { key: "A", text: "", assets: [] },
  { key: "B", text: "", assets: [] },
  { key: "C", text: "", assets: [] },
  { key: "D", text: "", assets: [] },
];

const makeSubjectCode = (name = "") => {
  const cleaned = name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return (cleaned.slice(0, 12) || "SUB").padEnd(2, "X");
};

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
  const [questionAssets, setQuestionAssets] = useState([]);
  const [options, setOptions] = useState(createInitialOptions);
  const [correctOptions, setCorrectOptions] = useState(["A"]);
  const [numericalValue, setNumericalValue] = useState("");
  const [allowDecimal, setAllowDecimal] = useState(false);
  const [solutionText, setSolutionText] = useState("");
  const [solutionAssets, setSolutionAssets] = useState([]);
  const [positiveMarks, setPositiveMarks] = useState(4);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  // Free-Aspect Cropper state: { file, target: 'question' | 'solution' | 'option', optionIdx?: number }
  const [cropJob, setCropJob] = useState(null);

  // Inline "+ Add New Subject / Chapter" Modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [newSubCode, setNewSubCode] = useState("");
  const [creatingSub, setCreatingSub] = useState(false);

  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [newChapTitle, setNewChapTitle] = useState("");
  const [newChapTerm, setNewChapTerm] = useState("");
  const [creatingChap, setCreatingChap] = useState(false);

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

  const loadSubjects = () =>
    catalogueApi
      .listSubjects({ isActive: true, limit: 100 })
      .then((res) => setSubjects(res?.data?.subjects || []))
      .catch(() => {});

  const loadChapters = (sid) => {
    if (!sid) {
      setChapters([]);
      setChapterId("");
      return Promise.resolve();
    }
    return catalogueApi
      .listChapters({ subjectId: sid, isActive: true, limit: 150 })
      .then((res) => setChapters(res?.data?.chapters || []))
      .catch(() => setChapters([]));
  };

  useEffect(() => {
    loadSubjects();
  }, []);

  useEffect(() => {
    loadChapters(subjectId);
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
    () =>
      chapters.map((c) => ({
        value: c._id,
        label: c.title || c.name,
        sublabel: c.term || undefined,
      })),
    [chapters]
  );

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

  // --- Inline Add New Subject ---
  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    setCreatingSub(true);
    setNotice({ type: "", text: "" });
    try {
      const code = (newSubCode.trim() || makeSubjectCode(newSubName)).toUpperCase();
      const res = await catalogueApi.createSubject({
        name: newSubName.trim(),
        code,
      });
      const created = res?.data?.subject;
      await loadSubjects();
      if (created?._id) {
        setSubjectId(created._id);
        setChapterId("");
      }
      setNewSubName("");
      setNewSubCode("");
      setSubjectModalOpen(false);
      setNotice({
        type: "success",
        text: `Subject "${created?.name || newSubName}" added and selected.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not create subject") });
    } finally {
      setCreatingSub(false);
    }
  };

  // --- Inline Add New Chapter ---
  const handleCreateChapter = async (e) => {
    e.preventDefault();
    if (!subjectId || !newChapTitle.trim()) return;
    setCreatingChap(true);
    setNotice({ type: "", text: "" });
    try {
      const res = await catalogueApi.createChapter({
        subjectId,
        title: newChapTitle.trim(),
        term: newChapTerm.trim() || null,
        order: chapters.length + 1,
      });
      const created = res?.data?.chapter;
      await loadChapters(subjectId);
      if (created?._id) {
        setChapterId(created._id);
      }
      setNewChapTitle("");
      setNewChapTerm("");
      setChapterModalOpen(false);
      setNotice({
        type: "success",
        text: `Chapter "${created?.title || newChapTitle}" added and selected.`,
      });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not create chapter") });
    } finally {
      setCreatingChap(false);
    }
  };

  // --- Image Pick -> Open Free-Aspect Cropper -> Upload to Cloudinary ---
  const openCropper = (file, target, optionIdx = null) => {
    if (!file) return;
    setCropJob({ file, target, optionIdx });
  };

  const handleCropConfirm = async (croppedFile, dims) => {
    if (!cropJob) return;
    setNotice({ type: "", text: "" });
    try {
      const res = await uploadApi.uploadQuestionAsset(croppedFile);
      const uploaded = res?.data?.asset;
      if (!uploaded?.publicId || !(uploaded?.secureUrl || uploaded?.url)) {
        throw new Error("Upload succeeded without asset URL");
      }

      const role =
        cropJob.target === "option"
          ? "OPTION_IMAGE"
          : cropJob.target === "solution"
            ? "SOLUTION_IMAGE"
            : "QUESTION_IMAGE";

      const assetObj = {
        publicId: uploaded.publicId,
        secureUrl: uploaded.secureUrl || uploaded.url,
        role,
        width: uploaded.width || dims?.width || null,
        height: uploaded.height || dims?.height || null,
        altText:
          cropJob.target === "option"
            ? `Option ${options[cropJob.optionIdx]?.key || ""}`
            : cropJob.target === "solution"
              ? "Solution diagram"
              : "Question diagram",
      };

      if (cropJob.target === "question") {
        setQuestionAssets((prev) => [...prev, assetObj]);
      } else if (cropJob.target === "solution") {
        setSolutionAssets((prev) => [...prev, assetObj]);
      } else if (cropJob.target === "option" && cropJob.optionIdx !== null) {
        setOptions((prev) =>
          prev.map((o, i) =>
            i === cropJob.optionIdx
              ? { ...o, assets: [...(o.assets || []), assetObj] }
              : o
          )
        );
      }
      setCropJob(null);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Image upload failed") });
    }
  };

  const removeAsset = async (target, publicId, optionIdx = null) => {
    if (target === "question") {
      setQuestionAssets((prev) => prev.filter((a) => a.publicId !== publicId));
    } else if (target === "solution") {
      setSolutionAssets((prev) => prev.filter((a) => a.publicId !== publicId));
    } else if (target === "option" && optionIdx !== null) {
      setOptions((prev) =>
        prev.map((o, i) =>
          i === optionIdx
            ? { ...o, assets: (o.assets || []).filter((a) => a.publicId !== publicId) }
            : o
        )
      );
    }
    // Zero-Waste immediate Cloudinary cleanup
    uploadApi.deleteAsset(publicId).catch(() => {});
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
        return { key: k, text: found?.text || "", assets: [] };
      });
      setOptions(filled);
    }
    setTab("create");
    setNotice({
      type: "success",
      text: "Loaded OCR draft into Question Creator. Review and save.",
    });
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });

    if (domain === "ACADEMIC" && (!subjectId || !chapterId)) {
      setNotice({ type: "error", text: "Please select both Subject and Chapter." });
      return;
    }

    if (!stemText.trim() && questionAssets.length === 0) {
      setNotice({
        type: "error",
        text: "Add question text or upload at least one question image.",
      });
      return;
    }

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
                .filter((o) => o.text.trim() || (o.assets && o.assets.length > 0))
                .map((o) => ({
                  key: o.key,
                  content: {
                    text: convertNaturalMathToLatex(o.text.trim()),
                    assets: o.assets || [],
                  },
                }))
            : [];

      const payload = {
        domain,
        ...(domain === "ACADEMIC" ? { subjectId, chapterId } : { categorySlug }),
        type,
        difficulty,
        language,
        content: {
          text: convertNaturalMathToLatex(stemText.trim()),
          assets: questionAssets,
        },
        options: formattedOptions,
        answer: {
          correctOptions: isObj ? correctOptions : [],
          ...(type === "NUMERICAL" ? { numericValue: Number(numericalValue) } : {}),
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
          content: {
            text: convertNaturalMathToLatex(solutionText.trim()),
            assets: solutionAssets,
          },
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
      setQuestionAssets([]);
      setSolutionText("");
      setSolutionAssets([]);
      setOptions(createInitialOptions());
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
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1A4A] text-white shadow-sm">
            <ShieldCheckIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1A4A]">
              Admin &amp; Reviewer Console
            </h1>
            <p className="text-sm text-slate-600">
              Auto-LaTeX questions, free-ratio cropped diagrams, OCR import, and manual grading.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs">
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
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  tab === t.key
                    ? "bg-[#0B1A4A] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {notice.text && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border p-4 text-sm font-medium ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.type === "error" ? (
            <AlertTriangleIcon className="h-5 w-5 shrink-0" />
          ) : (
            <CheckCircleIcon className="h-5 w-5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* TAB 1: CREATE QUESTION */}
      {tab === "create" && (
        <form
          onSubmit={handleCreateQuestion}
          className="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <PopupSelect
              label="Domain"
              value={domain}
              onChange={setDomain}
              options={DOMAIN_OPTIONS}
            />

            <PopupSelect
              label="Question Type"
              value={type}
              onChange={setType}
              options={QUESTION_TYPE_OPTIONS}
            />

            <div className="grid grid-cols-2 gap-3">
              <PopupSelect
                label="Difficulty"
                value={difficulty}
                onChange={setDifficulty}
                options={DIFFICULTY_OPTIONS}
              />
              <PopupSelect
                label="Language"
                value={language}
                onChange={setLanguage}
                options={LANGUAGE_OPTIONS}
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
                placeholder="Select Subject"
                searchable
                addNewLabel="+ Add New Subject"
                onAddNew={() => setSubjectModalOpen(true)}
              />

              <PopupSelect
                label="Chapter"
                value={chapterId}
                onChange={setChapterId}
                options={chapterOptions}
                placeholder={subjectId ? "Select Chapter" : "Select Subject first"}
                disabled={!subjectId}
                searchable
                addNewLabel="+ Add New Chapter"
                onAddNew={subjectId ? () => setChapterModalOpen(true) : null}
              />
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Fun Category Slug
              </label>
              <input
                type="text"
                required
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full max-w-sm rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>
          )}

          {/* Smart Auto-Math & Quick Insert Toolbar */}
          <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#0B1A4A]">
                Auto-Math Active: type a/b, x^2, x², H₂O, sqrt(x), π directly
              </p>
              <button
                type="button"
                onClick={() => setStemText((prev) => convertNaturalMathToLatex(prev))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 transition-colors"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
                <span>Convert to LaTeX</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LATEX_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setStemText((prev) => prev + s.code)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#0B1A4A] hover:border-blue-400 hover:bg-blue-50"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Question Text + Live KaTeX Preview */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Question Text
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 transition-colors">
                  <ImageIcon className="h-4 w-4" />
                  <span>Add &amp; Crop Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) openCropper(f, "question");
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={4}
                value={stemText}
                onChange={(e) => setStemText(e.target.value)}
                placeholder="e.g. Find the value of (x+1)/(x-1) + x² + sqrt(2) when x = 3."
                className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
              />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Live KaTeX Preview
              </p>
              <div className="mt-2.5 text-base text-slate-900 leading-relaxed">
                <MathText text={stemText || "Preview renders math automatically as you type..."} />
              </div>
              {questionAssets.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {questionAssets.map((a) => (
                    <div key={a.publicId} className="relative group">
                      <img
                        src={a.secureUrl}
                        alt={a.altText}
                        className="h-24 rounded-xl border border-slate-200 bg-white object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => removeAsset("question", a.publicId)}
                        aria-label="Remove question image"
                        className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white shadow-sm hover:bg-red-700"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Options with Auto-LaTeX Preview & Cropped Image Upload */}
          {(type === "SINGLE_CORRECT" || type === "MULTIPLE_CORRECT") && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Options (Tap letter to mark correct • Auto-LaTeX &amp; Cropped Image supported)
              </p>
              <div className="grid gap-3.5 sm:grid-cols-2">
                {options.map((opt, idx) => {
                  const isCorrect = correctOptions.includes(opt.key);
                  return (
                    <div
                      key={opt.key}
                      className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                        isCorrect
                          ? "border-emerald-300 bg-emerald-50/40"
                          : "border-slate-200 bg-slate-50/40"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCorrectKey(opt.key)}
                          className={`h-10 w-10 shrink-0 rounded-xl text-sm font-extrabold transition-colors ${
                            isCorrect
                              ? "bg-emerald-600 text-white shadow-xs"
                              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                          }`}
                        >
                          {opt.key}
                        </button>
                        <input
                          type="text"
                          value={opt.text}
                          onChange={(e) =>
                            setOptions((prev) =>
                              prev.map((o, i) =>
                                i === idx ? { ...o, text: e.target.value } : o
                              )
                            )
                          }
                          placeholder={`Option ${opt.key} (e.g. a/b, x², sqrt(3))`}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] outline-none focus:border-blue-600"
                        />
                        <label
                          title={`Upload cropped image for Option ${opt.key}`}
                          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
                        >
                          <ImageIcon className="h-4 w-4" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) openCropper(f, "option", idx);
                            }}
                          />
                        </label>
                      </div>

                      {opt.text.trim() && (
                        <div className="rounded-xl bg-white px-3 py-2 text-sm text-slate-800 border border-slate-100">
                          <span className="mr-1.5 text-[11px] font-bold uppercase text-slate-400">
                            Preview:
                          </span>
                          <MathText text={opt.text} />
                        </div>
                      )}

                      {opt.assets?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {opt.assets.map((a) => (
                            <div key={a.publicId} className="relative">
                              <img
                                src={a.secureUrl}
                                alt={a.altText}
                                className="h-20 rounded-xl border border-slate-200 bg-white object-contain"
                              />
                              <button
                                type="button"
                                onClick={() => removeAsset("option", a.publicId, idx)}
                                aria-label="Remove option image"
                                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white"
                              >
                                <CloseIcon className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {type === "NUMERICAL" && (
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Correct Numerical Value
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={numericalValue}
                  onChange={(e) => setNumericalValue(e.target.value)}
                  className="rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 pb-3">
                <input
                  type="checkbox"
                  checked={allowDecimal}
                  onChange={(e) => setAllowDecimal(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Allow Decimal Input
              </label>
            </div>
          )}

          {/* Marks + Model Solution with Live Preview & Image */}
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Positive Marks
              </label>
              <input
                type="number"
                min={0}
                value={positiveMarks}
                onChange={(e) => setPositiveMarks(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Negative Marks
              </label>
              <input
                type="number"
                min={0}
                step="0.25"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
              />
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Model Solution (Auto-LaTeX)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100">
                  <ImageIcon className="h-3.5 w-3.5 text-blue-600" />
                  <span>Solution Image</span>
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
              <input
                type="text"
                value={solutionText}
                onChange={(e) => setSolutionText(e.target.value)}
                placeholder="e.g. Using E_n = -13.6/n^2 eV..."
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
              />
              {solutionText.trim() && (
                <div className="mt-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                  <MathText text={solutionText} />
                </div>
              )}
              {solutionAssets.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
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
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-white"
                      >
                        <CloseIcon className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <PlusIcon className="h-5 w-5" />
              <span>{submitting ? "Saving..." : "Save Question"}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: BULK PDF / IMAGE OCR IMPORT */}
      {tab === "ocr" && (
        <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs">
          <div>
            <h2 className="text-lg font-bold text-[#0B1A4A]">Bulk PDF / Image OCR Review</h2>
            <p className="text-sm text-slate-600">
              Upload a question paper PDF or photo. Qurix extracts candidate questions so you can review and save them cleanly.
            </p>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center hover:border-blue-400">
            <LayersIcon className="h-9 w-9 text-blue-600" />
            <span className="mt-2.5 text-base font-bold text-[#0B1A4A]">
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
                  className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex-1 min-w-[200px]">
                    <span className="rounded-lg bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                      #{cand.index} • {cand.type}
                    </span>
                    <div className="mt-2 text-sm text-slate-900">
                      <MathText text={cand.stem} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadCandidateIntoCreator(cand)}
                    className="rounded-xl bg-[#0B1A4A] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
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
            <div className="h-32 animate-pulse rounded-3xl bg-white border border-slate-200" />
          ) : reviewList.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No draft questions waiting for review.
            </div>
          ) : (
            reviewList.map((q) => (
              <div
                key={q._id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex-1 min-w-[220px]">
                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">{q.type}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                      {q.difficulty}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                      {q.language}
                    </span>
                  </div>
                  <div className="mt-2.5 text-base text-slate-900">
                    <MathText text={q.content?.text || ""} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(q._id, "APPROVED")}
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(q._id, "REJECTED")}
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100"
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
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0B1A4A]">
                    Grading: {activeGrading.resultItem.testId?.title}
                  </h2>
                  <p className="text-sm text-slate-500">
                    Student: {activeGrading.resultItem.userId?.fullName || "Student"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveGrading(null)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600"
                >
                  Back to Queue
                </button>
              </div>

              {activeGrading.questions.map((q, idx) => (
                <div
                  key={q.questionId}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="text-base font-semibold text-slate-900">
                    Q{idx + 1}. <MathText text={q.content?.text || ""} />
                  </div>
                  <div className="rounded-xl bg-white p-3.5 text-sm text-slate-700 border border-slate-200">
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
                            className="h-36 rounded-xl border border-slate-200 object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm font-bold text-[#0B1A4A]">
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
                      className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                    />
                  </div>
                </div>
              ))}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={submitManualGrades}
                  className="rounded-2xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Finalize Grades
                </button>
              </div>
            </div>
          ) : gradingLoading ? (
            <div className="h-32 animate-pulse rounded-3xl bg-white border border-slate-200" />
          ) : pendingList.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No subjective attempts pending manual grading.
            </div>
          ) : (
            pendingList.map((item) => (
              <div
                key={item._id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <p className="text-base font-bold text-[#0B1A4A]">
                    {item.testId?.title || "Subjective Test"}
                  </p>
                  <p className="text-xs text-slate-600">
                    {item.userId?.fullName || "Student"} (@{item.userId?.username || "user"}) •{" "}
                    {formatDateIST(item.evaluatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 border border-amber-200">
                    <ClockIcon className="h-4 w-4" />
                    {item.pendingManualCount} Pending
                  </span>
                  <button
                    type="button"
                    onClick={() => openGradingDetail(item)}
                    className="rounded-2xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                  >
                    Inspect &amp; Grade
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* POPUP MODAL: ADD NEW SUBJECT */}
      {subjectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          onClick={() => setSubjectModalOpen(false)}
        >
          <form
            onSubmit={handleCreateSubject}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1A4A]">Add New Subject</h3>
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Subject Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newSubName}
                onChange={(e) => {
                  setNewSubName(e.target.value);
                  if (!newSubCode) setNewSubCode(makeSubjectCode(e.target.value));
                }}
                placeholder="e.g. Computer Science"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px] outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Subject Code (Uppercase)
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={20}
                value={newSubCode}
                onChange={(e) => setNewSubCode(e.target.value.toUpperCase())}
                placeholder="e.g. CS"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px] font-mono uppercase outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingSub}
                className="rounded-xl bg-[#0B1A4A] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {creatingSub ? "Adding..." : "Add Subject"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* POPUP MODAL: ADD NEW CHAPTER */}
      {chapterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          onClick={() => setChapterModalOpen(false)}
        >
          <form
            onSubmit={handleCreateChapter}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1A4A]">Add New Chapter</h3>
              <button
                type="button"
                onClick={() => setChapterModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Chapter Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newChapTitle}
                onChange={(e) => setNewChapTitle(e.target.value)}
                placeholder="e.g. Electrostatics"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px] outline-none focus:border-blue-600"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Semester / Term (Optional)
              </label>
              <input
                type="text"
                value={newChapTerm}
                onChange={(e) => setNewChapTerm(e.target.value)}
                placeholder="e.g. SEM_1, Class 12"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px] outline-none focus:border-blue-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setChapterModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingChap}
                className="rounded-xl bg-[#0B1A4A] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {creatingChap ? "Adding..." : "Add Chapter"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FREE-ASPECT INTERACTIVE IMAGE CROPPER MODAL */}
      {cropJob && (
        <ImageCropModal
          file={cropJob.file}
          title={
            cropJob.target === "option"
              ? `Crop Option ${options[cropJob.optionIdx]?.key || ""} Image`
              : cropJob.target === "solution"
                ? "Crop Solution Diagram"
                : "Crop Question Diagram"
          }
          onCancel={() => setCropJob(null)}
          onConfirm={handleCropConfirm}
        />
      )}
    </div>
  );
}
