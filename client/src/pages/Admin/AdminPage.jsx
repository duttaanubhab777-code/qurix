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
  SparklesIcon,
  CloseIcon,
  SearchIcon,
} from "../../components/ui/Icons.jsx";

const DOMAIN_OPTIONS = [
  { value: "ACADEMIC", label: "Academic", sublabel: "JEE, WBJEE, NEET, Boards" },
  { value: "NON_ACADEMIC", label: "Non-Academic (Fun Quiz)", sublabel: "Trivia & general quizzes" },
];

const QUESTION_TYPE_OPTIONS = [
  { value: "SINGLE_CORRECT", label: "Single Correct (MCQ)", sublabel: "1 right option" },
  { value: "MULTIPLE_CORRECT", label: "Multiple Correct (MSQ)", sublabel: "1 or more right options" },
  { value: "ASSERTION_REASON", label: "Assertion & Reason", sublabel: "Statement A & Reason R" },
  { value: "MATRIX_MATCH", label: "Matrix Match", sublabel: "Match column I & II" },
  { value: "NUMERICAL", label: "Numerical Value", sublabel: "Decimal / tolerance answer" },
  { value: "INTEGER", label: "Integer Type", sublabel: "Exact integer answer" },
  { value: "TRUE_FALSE", label: "True / False", sublabel: "2-choice verification" },
  { value: "SHORT_ANSWER", label: "Short Answer (Board)", sublabel: "1–3 marks manual grading" },
  { value: "LONG_ANSWER", label: "Long Answer (Broad)", sublabel: "5+ marks manual grading" },
];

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
  { value: "MANUAL", label: "Manual Grading", sublabel: "Board Short / Long answers" },
];

const STATUS_OPTIONS = [
  { value: "APPROVED", label: "Publish Immediately (APPROVED)" },
  { value: "DRAFT", label: "Save as Draft (DRAFT)" },
  { value: "PENDING_REVIEW", label: "Send to Review (PENDING_REVIEW)" },
];

const PYQ_EXAM_OPTIONS = [
  { value: "JEE_MAIN", label: "JEE Main" },
  { value: "JEE_ADV", label: "JEE Advanced" },
  { value: "WBJEE", label: "WBJEE" },
  { value: "NEET", label: "NEET UG" },
  { value: "WBCHSE", label: "WBCHSE Board" },
  { value: "CBSE", label: "CBSE Board" },
];

const QUICK_PRESETS = [
  {
    label: "JEE Main MCQ",
    type: "SINGLE_CORRECT",
    positive: 4,
    negative: 1,
    partial: 0,
    strategy: "EXACT_MATCH",
    timeSec: 120,
  },
  {
    label: "JEE Numerical",
    type: "NUMERICAL",
    positive: 4,
    negative: 0,
    partial: 0,
    strategy: "NUMERICAL_TOLERANCE",
    timeSec: 120,
  },
  {
    label: "JEE Adv MSQ",
    type: "MULTIPLE_CORRECT",
    positive: 4,
    negative: 2,
    partial: 1,
    strategy: "PARTIAL_PER_OPTION",
    timeSec: 150,
  },
  {
    label: "WBJEE Cat-3",
    type: "MULTIPLE_CORRECT",
    positive: 2,
    negative: 0,
    partial: 0,
    strategy: "PARTIAL_PROPORTIONAL",
    timeSec: 120,
  },
  {
    label: "NEET UG",
    type: "SINGLE_CORRECT",
    positive: 4,
    negative: 1,
    partial: 0,
    strategy: "EXACT_MATCH",
    timeSec: 60,
  },
  {
    label: "Board Broad",
    type: "LONG_ANSWER",
    positive: 5,
    negative: 0,
    partial: 0,
    strategy: "MANUAL",
    timeSec: 240,
  },
];

const LATEX_SNIPPETS = [
  { label: "a/b", code: " a/b " },
  { label: "x^2", code: " x^2 " },
  { label: "E_n", code: " E_n " },
  { label: "sqrt()", code: " sqrt(x) " },
  { label: "π", code: " π " },
  { label: "θ", code: " θ " },
  { label: "±", code: " ± " },
  { label: "→", code: " → " },
  { label: "int", code: " $\\int_{a}^{b} f(x)\\,dx$ " },
  { label: "sum", code: " $\\sum_{i=1}^{n}$ " },
];

const OPTION_KEYS = ["A", "B", "C", "D", "E", "F"];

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

const OPTION_BASED_TYPES = new Set([
  "SINGLE_CORRECT",
  "MULTIPLE_CORRECT",
  "ASSERTION_REASON",
  "MATRIX_MATCH",
]);

const NUMERIC_TYPES = new Set(["NUMERICAL", "INTEGER"]);
const SUBJECTIVE_TYPES = new Set(["SHORT_ANSWER", "LONG_ANSWER"]);

export default function AdminPage() {
  const [tab, setTab] = useState("create"); // create | ocr | review | grading
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [exams, setExams] = useState([]);
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [seedingSyllabus, setSeedingSyllabus] = useState(false);

  // Create Question Form — Full Backend Schema
  const [domain, setDomain] = useState("ACADEMIC");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [topicSlug, setTopicSlug] = useState("");
  const [classLevels, setClassLevels] = useState(["11", "12"]);
  const [selectedExamIds, setSelectedExamIds] = useState([]);
  const [term, setTerm] = useState("");
  const [categorySlug, setCategorySlug] = useState("pop-culture-fun");

  const [type, setType] = useState("SINGLE_CORRECT");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [nature, setNature] = useState("CONCEPTUAL");
  const [language, setLanguage] = useState("EN");
  const [status, setStatus] = useState("APPROVED");
  const [estimatedTimeSec, setEstimatedTimeSec] = useState(120);
  const [tagsInput, setTagsInput] = useState("");

  const [stemText, setStemText] = useState("");
  const [questionAssets, setQuestionAssets] = useState([]);
  const [options, setOptions] = useState(createInitialOptions);
  const [correctOptions, setCorrectOptions] = useState(["A"]);

  // Numerical / Integer
  const [numericValue, setNumericValue] = useState("");
  const [tolerance, setTolerance] = useState("");
  const [rangeMin, setRangeMin] = useState("");
  const [rangeMax, setRangeMax] = useState("");
  const [unit, setUnit] = useState("");
  const [allowDecimal, setAllowDecimal] = useState(false);
  const [decimalPlaces, setDecimalPlaces] = useState(2);
  const [allowNegative, setAllowNegative] = useState(true);

  // Subjective model answer
  const [subjectiveAnswer, setSubjectiveAnswer] = useState("");

  // Marks & Scoring Strategy
  const [scoringStrategy, setScoringStrategy] = useState("EXACT_MATCH");
  const [positiveMarks, setPositiveMarks] = useState(4);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [partialMarks, setPartialMarks] = useState(0);

  // PYQ Metadata
  const [isPyq, setIsPyq] = useState(false);
  const [pyqExamCode, setPyqExamCode] = useState("JEE_MAIN");
  const [pyqYear, setPyqYear] = useState(new Date().getFullYear());
  const [pyqShift, setPyqShift] = useState("");
  const [pyqReference, setPyqReference] = useState("");

  // Solution & Hint
  const [solutionHint, setSolutionHint] = useState("");
  const [solutionText, setSolutionText] = useState("");
  const [solutionAssets, setSolutionAssets] = useState([]);

  const [dupStatus, setDupStatus] = useState(null);
  const [checkingDup, setCheckingDup] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Free-Aspect Cropper state
  const [cropJob, setCropJob] = useState(null);

  // Inline "+ Add New Subject / Chapter / Topic" Modals
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [newSubCode, setNewSubCode] = useState("");
  const [creatingSub, setCreatingSub] = useState(false);

  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [newChapTitle, setNewChapTitle] = useState("");
  const [newChapTerm, setNewChapTerm] = useState("");
  const [newChapClass, setNewChapClass] = useState("11");
  const [creatingChap, setCreatingChap] = useState(false);

  const [topicModalOpen, setTopicModalOpen] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [creatingTopic, setCreatingTopic] = useState(false);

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

  const loadCatalogue = () =>
    Promise.all([
      catalogueApi.listSubjects({ isActive: true, limit: 100 }),
      catalogueApi.listExams({ isActive: true, limit: 50 }),
    ])
      .then(([subRes, examRes]) => {
        setSubjects(subRes?.data?.subjects || []);
        setExams(examRes?.data?.exams || []);
      })
      .catch(() => {});

  const loadChapters = (sid) => {
    if (!sid) {
      setChapters([]);
      setChapterId("");
      setTopicSlug("");
      return Promise.resolve();
    }
    return catalogueApi
      .listChapters({ subjectId: sid, isActive: true, limit: 150 })
      .then((res) => setChapters(res?.data?.chapters || []))
      .catch(() => setChapters([]));
  };

  useEffect(() => {
    loadCatalogue();
  }, []);

  useEffect(() => {
    loadChapters(subjectId);
  }, [subjectId]);

  const activeChapter = useMemo(
    () => chapters.find((c) => c._id === chapterId) || null,
    [chapters, chapterId]
  );

  // Auto-sync classLevels & term when a chapter is selected
  useEffect(() => {
    if (!activeChapter) return;
    if (activeChapter.classLevels?.length > 0) {
      setClassLevels(activeChapter.classLevels);
    }
    if (activeChapter.term) {
      setTerm(activeChapter.term);
    }
  }, [activeChapter]);

  // Auto-align scoringStrategy when question type changes
  const handleTypeChange = (nextType) => {
    setType(nextType);
    if (NUMERIC_TYPES.has(nextType)) {
      setScoringStrategy("NUMERICAL_TOLERANCE");
      setAllowDecimal(nextType === "NUMERICAL");
    } else if (SUBJECTIVE_TYPES.has(nextType)) {
      setScoringStrategy("MANUAL");
      setNegativeMarks(0);
    } else if (nextType === "MULTIPLE_CORRECT") {
      setScoringStrategy("PARTIAL_PER_OPTION");
      setPartialMarks(1);
    } else {
      setScoringStrategy("EXACT_MATCH");
      setPartialMarks(0);
    }
  };

  const applyPreset = (preset) => {
    setType(preset.type);
    setPositiveMarks(preset.positive);
    setNegativeMarks(preset.negative);
    setPartialMarks(preset.partial);
    setScoringStrategy(preset.strategy);
    setEstimatedTimeSec(preset.timeSec);
    setAllowDecimal(preset.type === "NUMERICAL");
    setNotice({ type: "success", text: `Applied "${preset.label}" scoring & type preset.` });
  };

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
        sublabel: [
          c.classLevels?.length ? `Class ${c.classLevels.join("/")}` : "",
          c.term || "",
          c.topics?.length ? `${c.topics.length} topics` : "",
        ]
          .filter(Boolean)
          .join(" • "),
      })),
    [chapters]
  );

  const topicOptions = useMemo(
    () => [
      { value: "", label: "General / Whole Chapter" },
      ...(activeChapter?.topics || []).map((t) => ({
        value: t.slug,
        label: t.title,
      })),
    ],
    [activeChapter]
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

  const handleSyncOfficialSyllabus = async () => {
    setSeedingSyllabus(true);
    setNotice({ type: "", text: "" });
    try {
      const res = await catalogueApi.seedOfficialSyllabus();
      const d = res?.data || {};
      await loadCatalogue();
      if (subjectId) await loadChapters(subjectId);
      setNotice({
        type: "success",
        text: `Synced official syllabus: ${d.subjectsSeeded || 10} subjects, ${d.chaptersSeeded || 82} chapters, ${d.examsSeeded || 0} exams & ${d.blueprintsSeeded || 0} blueprints.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: getErrorMessage(err, "Only Admins can sync the official syllabus"),
      });
    } finally {
      setSeedingSyllabus(false);
    }
  };

  const toggleCorrectKey = (key) => {
    if (type === "MULTIPLE_CORRECT" || type === "MATRIX_MATCH") {
      setCorrectOptions((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
    } else {
      setCorrectOptions([key]);
    }
  };

  const toggleClassLevel = (lvl) => {
    setClassLevels((prev) =>
      prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl]
    );
  };

  const toggleExamId = (id) => {
    setSelectedExamIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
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
      await loadCatalogue();
      if (created?._id) {
        setSubjectId(created._id);
        setChapterId("");
        setTopicSlug("");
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
        classLevels: newChapClass ? [newChapClass] : [],
        term: newChapTerm.trim() || null,
        order: chapters.length + 1,
      });
      const created = res?.data?.chapter;
      await loadChapters(subjectId);
      if (created?._id) {
        setChapterId(created._id);
        setTopicSlug("");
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

  // --- Inline Add New Topic to Active Chapter ---
  const handleCreateTopic = async (e) => {
    e.preventDefault();
    if (!chapterId || !newTopicTitle.trim()) return;
    setCreatingTopic(true);
    setNotice({ type: "", text: "" });
    try {
      const res = await catalogueApi.addChapterTopic(chapterId, {
        title: newTopicTitle.trim(),
      });
      const updatedChapter = res?.data?.chapter;
      await loadChapters(subjectId);
      const lastTopic = updatedChapter?.topics?.[updatedChapter.topics.length - 1];
      if (lastTopic?.slug) setTopicSlug(lastTopic.slug);
      setNewTopicTitle("");
      setTopicModalOpen(false);
      setNotice({ type: "success", text: `Topic "${newTopicTitle.trim()}" added.` });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not add topic") });
    } finally {
      setCreatingTopic(false);
    }
  };

  // --- Duplicate Check ---
  const handleCheckDuplicate = async () => {
    if (!stemText.trim()) return;
    setCheckingDup(true);
    setDupStatus(null);
    try {
      const res = await questionApi.checkDuplicate({
        domain,
        type,
        language,
        content: { text: convertNaturalMathToLatex(stemText.trim()), assets: questionAssets },
        options: OPTION_BASED_TYPES.has(type)
          ? options
              .filter((o) => o.text.trim() || o.assets?.length)
              .map((o) => ({
                key: o.key,
                content: { text: convertNaturalMathToLatex(o.text.trim()), assets: o.assets || [] },
              }))
          : [],
      });
      setDupStatus(res?.data || { isDuplicate: false });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Duplicate check failed") });
    } finally {
      setCheckingDup(false);
    }
  };

  // --- Image Cropper -> Cloudinary Upload ---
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
    handleTypeChange(cand.type || "SINGLE_CORRECT");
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
      text: "Loaded OCR draft into Question Studio. Review and save.",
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
      const isOptionBased = OPTION_BASED_TYPES.has(type);
      const isTF = type === "TRUE_FALSE";
      const isNum = NUMERIC_TYPES.has(type);
      const isSubj = SUBJECTIVE_TYPES.has(type);

      const formattedOptions = isTF
        ? [
            { key: "A", content: { text: "True", assets: [] } },
            { key: "B", content: { text: "False", assets: [] } },
          ]
        : isOptionBased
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

      const parsedTags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const answerPayload = {
        correctOptions: isOptionBased || isTF ? correctOptions : [],
        ...(isNum
          ? {
              numericValue: numericValue !== "" ? Number(numericValue) : null,
              numericRange: {
                min: rangeMin !== "" ? Number(rangeMin) : null,
                max: rangeMax !== "" ? Number(rangeMax) : null,
              },
              tolerance: tolerance !== "" ? Number(tolerance) : null,
              unit: unit.trim() || null,
            }
          : {}),
        ...(isSubj && subjectiveAnswer.trim()
          ? { textAnswer: convertNaturalMathToLatex(subjectiveAnswer.trim()) }
          : {}),
      };

      const payload = {
        domain,
        ...(domain === "ACADEMIC"
          ? {
              subjectId,
              chapterId,
              academic: {
                classLevels,
                examIds: selectedExamIds,
                term: term || null,
              },
              source: isPyq
                ? {
                    isPyq: true,
                    examCode: pyqExamCode || null,
                    year: pyqYear ? Number(pyqYear) : null,
                    shift: pyqShift.trim() || null,
                    reference: pyqReference.trim(),
                  }
                : { isPyq: false },
            }
          : { categorySlug }),
        topicSlug: topicSlug || null,
        type,
        difficulty,
        nature: nature || null,
        language,
        status,
        tags: parsedTags,
        estimatedTimeSec: Number(estimatedTimeSec) || 60,
        content: {
          text: convertNaturalMathToLatex(stemText.trim()),
          assets: questionAssets,
        },
        options: formattedOptions,
        answer: answerPayload,
        ...(isNum
          ? {
              numericConfig: {
                allowDecimal: type === "INTEGER" ? false : allowDecimal,
                decimalPlaces: type === "INTEGER" ? 0 : allowDecimal ? Number(decimalPlaces) : 0,
                allowNegative,
              },
            }
          : {}),
        solution: {
          hint: convertNaturalMathToLatex(solutionHint.trim()),
          content: {
            text: convertNaturalMathToLatex(solutionText.trim()),
            assets: solutionAssets,
          },
        },
        marks: {
          positive: Number(positiveMarks),
          negative: Number(negativeMarks),
          partial: Number(partialMarks),
          strategy: scoringStrategy,
        },
      };

      const res = await questionApi.create(payload);
      setNotice({
        type: "success",
        text: `Question saved (${res?.data?.question?.status || status})! Ready for the next question.`,
      });
      setStemText("");
      setQuestionAssets([]);
      setSolutionHint("");
      setSolutionText("");
      setSolutionAssets([]);
      setSubjectiveAnswer("");
      setNumericValue("");
      setRangeMin("");
      setRangeMax("");
      setDupStatus(null);
      setOptions(createInitialOptions());
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not create question") });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewDecision = async (questionId, nextStatus) => {
    setNotice({ type: "", text: "" });
    try {
      await questionApi.review(questionId, { status: nextStatus });
      setReviewList((prev) => prev.filter((q) => q._id !== questionId));
      setNotice({ type: "success", text: `Question marked ${nextStatus}.` });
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
      {/* Header + 1-Click Syllabus Sync + Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B1A4A] text-white shadow-sm">
            <ShieldCheckIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1A4A]">
              Admin Question Studio
            </h1>
            <p className="text-sm text-slate-600">
              Full JEE, NEET, WBJEE &amp; Board syllabus, auto-LaTeX, cropped diagrams &amp; grading.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seedingSyllabus}
            onClick={handleSyncOfficialSyllabus}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 transition-colors"
          >
            <SparklesIcon className="h-4 w-4 text-amber-600" />
            <span>{seedingSyllabus ? "Syncing Syllabus..." : "Sync Official Syllabus"}</span>
          </button>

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

      {/* TAB 1: ADVANCED QUESTION STUDIO */}
      {tab === "create" && (
        <form
          onSubmit={handleCreateQuestion}
          className="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-7 shadow-xs"
        >
          {/* 1-Tap Exam Presets */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              1-Tap Exam Pattern Preset (Auto-sets Type, Marks &amp; Strategy)
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1A4A] hover:border-blue-500 hover:bg-blue-50 transition-colors"
                >
                  {p.label} (+{p.positive}/-{p.negative})
                </button>
              ))}
            </div>
          </div>

          {/* Section A: Classification & Syllabus */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <PopupSelect
              label="Domain"
              value={domain}
              onChange={setDomain}
              options={DOMAIN_OPTIONS}
            />
            <PopupSelect
              label="Question Type"
              value={type}
              onChange={handleTypeChange}
              options={QUESTION_TYPE_OPTIONS}
            />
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

          {domain === "ACADEMIC" ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <PopupSelect
                  label="Subject"
                  value={subjectId}
                  onChange={(val) => {
                    setSubjectId(val);
                    setChapterId("");
                    setTopicSlug("");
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
                  onChange={(val) => {
                    setChapterId(val);
                    setTopicSlug("");
                  }}
                  options={chapterOptions}
                  placeholder={subjectId ? "Select Chapter" : "Select Subject first"}
                  disabled={!subjectId}
                  searchable
                  addNewLabel="+ Add New Chapter"
                  onAddNew={subjectId ? () => setChapterModalOpen(true) : null}
                />

                <PopupSelect
                  label="Topic"
                  value={topicSlug}
                  onChange={setTopicSlug}
                  options={topicOptions}
                  placeholder={chapterId ? "Select Topic" : "Select Chapter first"}
                  disabled={!chapterId}
                  searchable
                  addNewLabel="+ Add New Topic"
                  onAddNew={chapterId ? () => setTopicModalOpen(true) : null}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <PopupSelect
                  label="Question Nature"
                  value={nature}
                  onChange={setNature}
                  options={NATURE_OPTIONS}
                />
                <PopupSelect
                  label="Semester / Term"
                  value={term}
                  onChange={setTerm}
                  options={TERM_OPTIONS}
                />
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                    Class Level
                  </label>
                  <div className="flex gap-2">
                    {["11", "12"].map((lvl) => {
                      const active = classLevels.includes(lvl);
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => toggleClassLevel(lvl)}
                          className={`flex-1 rounded-2xl border py-3 text-sm font-bold transition-colors ${
                            active
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          Class {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Target Exams multi-select pills */}
              {exams.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                    Target Exams (Tap to tag)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {exams.map((ex) => {
                      const active = selectedExamIds.includes(ex._id);
                      return (
                        <button
                          key={ex._id}
                          type="button"
                          onClick={() => toggleExamId(ex._id)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                            active
                              ? "border-[#0B1A4A] bg-[#0B1A4A] text-white"
                              : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"
                          }`}
                        >
                          {ex.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
                className="w-full max-w-sm rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-600"
              />
            </div>
          )}

          {/* Section B: Smart Auto-Math & Question Stem + Cropped Image */}
          <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#0B1A4A]">
                Auto-Math: type a/b, x^2, x², 10⁻³, H₂O, sqrt(x), π/2 directly
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={checkingDup || !stemText.trim()}
                  onClick={handleCheckDuplicate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <SearchIcon className="h-3.5 w-3.5" />
                  <span>{checkingDup ? "Checking..." : "Check Duplicate"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStemText((prev) => convertNaturalMathToLatex(prev))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <SparklesIcon className="h-3.5 w-3.5" />
                  <span>Convert to LaTeX</span>
                </button>
              </div>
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
            {dupStatus && (
              <p
                className={`text-xs font-bold ${
                  dupStatus.isDuplicate ? "text-red-700" : "text-emerald-700"
                }`}
              >
                {dupStatus.isDuplicate
                  ? "Warning: A question with identical content already exists in the Question Bank!"
                  : "Clean: No duplicate question found."}
              </p>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                  Question Text
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100">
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
                    <div key={a.publicId} className="relative">
                      <img
                        src={a.secureUrl}
                        alt={a.altText}
                        className="h-24 rounded-xl border border-slate-200 bg-white object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => removeAsset("question", a.publicId)}
                        aria-label="Remove question image"
                        className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white shadow-sm"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Section C: Adaptive Answer / Options */}
          {OPTION_BASED_TYPES.has(type) && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Options (Tap letter to mark correct • Auto-LaTeX &amp; Cropped Image)
                </p>
                {options.length < OPTION_KEYS.length && (
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => [
                        ...prev,
                        { key: OPTION_KEYS[prev.length], text: "", assets: [] },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    <span>Add Option</span>
                  </button>
                )}
              </div>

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
                          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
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

          {type === "TRUE_FALSE" && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Correct Answer
              </p>
              <div className="flex gap-3 max-w-sm">
                {[
                  { key: "A", label: "True" },
                  { key: "B", label: "False" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setCorrectOptions([opt.key])}
                    className={`flex-1 rounded-2xl border py-3 text-sm font-bold ${
                      correctOptions[0] === opt.key
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 bg-white text-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {NUMERIC_TYPES.has(type) && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                    Exact Value
                  </label>
                  <input
                    type="number"
                    step="any"
                    required={rangeMin === "" || rangeMax === ""}
                    value={numericValue}
                    onChange={(e) => setNumericValue(e.target.value)}
                    placeholder="e.g. 13.6"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                    Tolerance (±)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={tolerance}
                    onChange={(e) => setTolerance(e.target.value)}
                    placeholder="e.g. 0.05"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                    Range Min (Opt)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={rangeMin}
                    onChange={(e) => setRangeMin(e.target.value)}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                    Range Max (Opt)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={rangeMax}
                    onChange={(e) => setRangeMax(e.target.value)}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                    Unit (Opt)
                  </label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="e.g. m/s, eV"
                    className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 text-sm font-semibold text-slate-700">
                {type === "NUMERICAL" && (
                  <>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={allowDecimal}
                        onChange={(e) => setAllowDecimal(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      Allow Decimal
                    </label>
                    {allowDecimal && (
                      <label className="inline-flex items-center gap-2">
                        <span>Decimals:</span>
                        <input
                          type="number"
                          min={1}
                          max={4}
                          value={decimalPlaces}
                          onChange={(e) => setDecimalPlaces(e.target.value)}
                          className="w-16 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-sm"
                        />
                      </label>
                    )}
                  </>
                )}
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowNegative}
                    onChange={(e) => setAllowNegative(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Allow Negative
                </label>
              </div>
            </div>
          )}

          {SUBJECTIVE_TYPES.has(type) && (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Model Subjective Answer Key (Shown to Students &amp; Graders)
              </label>
              <textarea
                rows={3}
                value={subjectiveAnswer}
                onChange={(e) => setSubjectiveAnswer(e.target.value)}
                placeholder="Write key marking points or full derivation..."
                className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-[15px]"
              />
            </div>
          )}

          {/* Section D: Scoring, Timing, PYQ Source & Status */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <PopupSelect
              label="Scoring Strategy"
              value={scoringStrategy}
              onChange={setScoringStrategy}
              options={STRATEGY_OPTIONS}
              className="lg:col-span-2"
            />
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                + Marks
              </label>
              <input
                type="number"
                min={0}
                step="0.5"
                value={positiveMarks}
                onChange={(e) => setPositiveMarks(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-[15px]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                - Negative
              </label>
              <input
                type="number"
                min={0}
                step="0.25"
                value={negativeMarks}
                onChange={(e) => setNegativeMarks(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-[15px]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Partial / Opt
              </label>
              <input
                type="number"
                min={0}
                step="0.25"
                value={partialMarks}
                onChange={(e) => setPartialMarks(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-[15px]"
              />
            </div>
          </div>

          {/* PYQ Source Box */}
          {domain === "ACADEMIC" && (
            <div className="rounded-2xl border border-purple-100 bg-purple-50/40 p-4 space-y-3">
              <label className="inline-flex items-center gap-2.5 text-sm font-bold text-purple-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPyq}
                  onChange={(e) => setIsPyq(e.target.checked)}
                  className="h-4 w-4 rounded text-purple-600"
                />
                <span>Mark as Previous Year Question (PYQ)</span>
              </label>

              {isPyq && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
                  <PopupSelect
                    label="PYQ Exam"
                    value={pyqExamCode}
                    onChange={setPyqExamCode}
                    options={PYQ_EXAM_OPTIONS}
                  />
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                      Year
                    </label>
                    <input
                      type="number"
                      min={1980}
                      max={2035}
                      value={pyqYear}
                      onChange={(e) => setPyqYear(e.target.value)}
                      className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                      Shift / Paper
                    </label>
                    <input
                      type="text"
                      value={pyqShift}
                      onChange={(e) => setPyqShift(e.target.value)}
                      placeholder="e.g. Jan 27 Shift 1"
                      className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                      Reference (Opt)
                    </label>
                    <input
                      type="text"
                      value={pyqReference}
                      onChange={(e) => setPyqReference(e.target.value)}
                      placeholder="e.g. NCERT Ch-4"
                      className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-3 text-[15px]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section E: Hint, Solution, Tags, Time & Publish Status */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Hint (Optional, Auto-LaTeX)
              </label>
              <input
                type="text"
                value={solutionHint}
                onChange={(e) => setSolutionHint(e.target.value)}
                placeholder="e.g. Apply conservation of angular momentum L = Iω"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Tags (Comma-separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="e.g. high-weightage, formula, tricky"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Step-by-Step Model Solution (Auto-LaTeX)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
                <ImageIcon className="h-3.5 w-3.5 text-blue-600" />
                <span>Add Solution Image</span>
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
              className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-[15px]"
            />
            {solutionText.trim() && (
              <div className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-800">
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

          <div className="grid gap-4 sm:grid-cols-3 items-end pt-2 border-t border-slate-100">
            <PopupSelect
              label="Save Status"
              value={status}
              onChange={setStatus}
              options={STATUS_OPTIONS}
            />
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Estimated Time (sec)
              </label>
              <input
                type="number"
                min={5}
                max={3600}
                value={estimatedTimeSec}
                onChange={(e) => setEstimatedTimeSec(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <PlusIcon className="h-5 w-5" />
              <span>{submitting ? "Saving Question..." : "Save Question"}</span>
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
                    Load into Studio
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
                placeholder="e.g. Statistics"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px]"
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
                placeholder="e.g. STAT"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px] font-mono uppercase"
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
                placeholder="e.g. Electromagnetic Waves"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Class
                </label>
                <div className="flex gap-1.5">
                  {["11", "12"].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewChapClass(c)}
                      className={`flex-1 rounded-xl border py-2.5 text-sm font-bold ${
                        newChapClass === c
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Semester (Opt)
                </label>
                <input
                  type="text"
                  value={newChapTerm}
                  onChange={(e) => setNewChapTerm(e.target.value)}
                  placeholder="SEM_3"
                  className="w-full rounded-2xl border border-slate-300 px-3.5 py-2.5 text-[15px]"
                />
              </div>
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

      {/* POPUP MODAL: ADD NEW TOPIC */}
      {topicModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          onClick={() => setTopicModalOpen(false)}
        >
          <form
            onSubmit={handleCreateTopic}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-[#0B1A4A]">Add New Topic</h3>
              <button
                type="button"
                onClick={() => setTopicModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                Topic Title
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newTopicTitle}
                onChange={(e) => setNewTopicTitle(e.target.value)}
                placeholder="e.g. Gauss's Law in Dielectrics"
                className="w-full rounded-2xl border border-slate-300 px-4 py-3 text-[15px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTopicModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingTopic}
                className="rounded-xl bg-[#0B1A4A] px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {creatingTopic ? "Adding..." : "Add Topic"}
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
