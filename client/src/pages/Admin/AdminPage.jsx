import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { catalogueApi } from "../../services/catalogue.api.js";
import { questionApi } from "../../services/question.api.js";
import { testApi } from "../../services/test.api.js";
import { resultApi } from "../../services/result.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { getErrorMessage } from "../../utils/format.js";
import { convertNaturalMathToLatex } from "../../utils/mathAutoConvert.js";
import MathText from "../../components/common/MathText.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import ImageCropModal from "../../components/ui/ImageCropModal.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Toast from "../../components/ui/Toast.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import {
  PlusIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClipboardCheckIcon,
  AlertTriangleIcon,
  LayersIcon,
  ImageIcon,
  SparklesIcon,
  CloseIcon,
  LockIcon,
  UnlockIcon,
  EditIcon,
  SlidersIcon,
} from "../../components/ui/Icons.jsx";
import { SectionCard, Chip, Collapsible, inputCls, labelCls } from "./StudioParts.jsx";
import SyllabusSection from "./SyllabusSection.jsx";
import AnswerSection from "./AnswerSection.jsx";
import CreateQuestionExtras from "./CreateQuestionExtras.jsx";
import BulkImportTab from "./BulkImportTab.jsx";
import CodeImportTab from "./CodeImportTab.jsx";
import ReviewQueueTab from "./ReviewQueueTab.jsx";
import GradingTab from "./GradingTab.jsx";
import CatalogueModals from "./CatalogueModals.jsx";
import AdminManageTab from "./AdminManageTab.jsx";
import {
  EXAM_PROFILES,
  inferProfileIdForQuestion,
  PROFILE_BY_ID,
  TYPE_META,
  TINT_CLASSES,
  filterSubjectsForProfile,
  filterChaptersForProfile,
  matchExamIds,
} from "./questionProfiles.js";
import {
  OPTION_KEYS,
  OPTION_BASED_TYPES,
  SINGLE_CHOICE_TYPES,
  NUMERIC_TYPES,
  SUBJECTIVE_TYPES,
  createInitialOptions,
  createAssertionReasonOptions,
  makeSubjectCode,
  normalizeCorrectOptions,
  suggestQuestionType,
  validateQuestionForm,
  buildQuestionPayload,
  candidateToFormPatch,
} from "./questionForm.js";

const STATUS_OPTIONS = [
  { value: "APPROVED", label: "Publish now", sublabel: "Visible to students immediately" },
  { value: "DRAFT", label: "Save as Draft", sublabel: "Only you can see it" },
  { value: "PENDING_REVIEW", label: "Send to Review", sublabel: "A reviewer approves it first" },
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
  { label: "∫", code: " $\\int_{a}^{b} f(x)\\,dx$ " },
  { label: "Σ", code: " $\\sum_{i=1}^{n}$ " },
];

const LOCK_STORAGE_KEY = "qurix_studio_syllabus_lock_v1";

const BASE_TABS = [
  { key: "create", label: "Create", icon: PlusIcon },
  { key: "ocr", label: "Bulk Import", icon: LayersIcon },
  { key: "code", label: "Code Upload", icon: SparklesIcon },
  { key: "review", label: "Review", icon: CheckCircleIcon },
  { key: "grading", label: "Grading", icon: ClipboardCheckIcon },
];

const readSavedLock = () => {
  try {
    const raw = localStorage.getItem(LOCK_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const strategyFor = (type) => {
  if (NUMERIC_TYPES.has(type)) return "NUMERICAL_TOLERANCE";
  if (SUBJECTIVE_TYPES.has(type)) return "MANUAL";
  if (type === "MULTIPLE_CORRECT") return "PARTIAL_PER_OPTION";
  return "EXACT_MATCH";
};

const SYLLABUS_ERROR_RE = /^(Select a|Pick or type)/;

export default function AdminPage() {
  const { user, isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const savedLock = useMemo(() => readSavedLock(), []);

  const [tab, setTab] = useState("create");
  const [syllabusLocked, setSyllabusLocked] = useState(() => Boolean(savedLock?.locked));
  const [editingQuestionId, setEditingQuestionId] = useState("");
  const [loadingEdit, setLoadingEdit] = useState(false);
  const editingQuestionIdRef = useRef("");
  const loadingEditRef = useRef(false);
  const loadedEditQuestionRef = useRef(null);
  const examsRef = useRef([]);
  const isAdminRef = useRef(isAdmin);

  const visibleTabs = useMemo(
    () =>
      isAdmin
        ? [...BASE_TABS, { key: "manage", label: "Manage", icon: SlidersIcon }]
        : BASE_TABS,
    [isAdmin]
  );
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [seedingSyllabus, setSeedingSyllabus] = useState(false);

  // ---------- Catalogue ----------
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [exams, setExams] = useState([]);
  const [catalogueState, setCatalogueState] = useState({ loading: true, error: "" });
  const [chaptersState, setChaptersState] = useState({ loading: false, error: "" });
  const [showAllSyllabus, setShowAllSyllabus] = useState(false);
  const chapterRequestRef = useRef(0);

  // ---------- Exam profile ----------
  const [profileId, setProfileId] = useState(() => (savedLock?.profileId && PROFILE_BY_ID[savedLock.profileId] ? savedLock.profileId : "JEE_MAIN"));
  const profile = PROFILE_BY_ID[profileId];
  const domain = profile.domain;

  // ---------- Question form ----------
  const [subjectId, setSubjectId] = useState(() => savedLock?.subjectId || "");
  const [chapterId, setChapterId] = useState(() => savedLock?.chapterId || "");
  const [topicSlug, setTopicSlug] = useState(() => savedLock?.topicSlug || "");
  const [classLevels, setClassLevels] = useState(["11", "12"]);
  const [selectedExamIds, setSelectedExamIds] = useState([]);
  const [term, setTerm] = useState("");
  const [categorySlug, setCategorySlug] = useState(() => savedLock?.categorySlug || "pop-culture-fun");

  const [type, setType] = useState("SINGLE_CORRECT");
  const [difficulty, setDifficulty] = useState("MEDIUM");
  const [nature, setNature] = useState("CONCEPTUAL");
  const [language, setLanguage] = useState("EN");
  const [status, setStatus] = useState(() => (isAdmin ? "APPROVED" : "DRAFT"));
  const [estimatedTimeSec, setEstimatedTimeSec] = useState(120);
  const [tagsInput, setTagsInput] = useState("");

  const [stemText, setStemText] = useState("");
  const [questionAssets, setQuestionAssets] = useState([]);
  const [options, setOptions] = useState(createInitialOptions);
  const [correctOptions, setCorrectOptions] = useState([]);

  const [numericValue, setNumericValue] = useState("");
  const [tolerance, setTolerance] = useState("");
  const [rangeMin, setRangeMin] = useState("");
  const [rangeMax, setRangeMax] = useState("");
  const [unit, setUnit] = useState("");
  const [allowDecimal, setAllowDecimal] = useState(false);
  const [decimalPlaces, setDecimalPlaces] = useState(2);
  const [allowNegative, setAllowNegative] = useState(true);

  const [subjectiveAnswer, setSubjectiveAnswer] = useState("");

  const [scoringStrategy, setScoringStrategy] = useState("EXACT_MATCH");
  const [positiveMarks, setPositiveMarks] = useState(4);
  const [negativeMarks, setNegativeMarks] = useState(1);
  const [partialMarks, setPartialMarks] = useState(0);

  const [isPyq, setIsPyq] = useState(false);
  const [pyqExamCode, setPyqExamCode] = useState("JEE_MAIN");
  const [pyqYear, setPyqYear] = useState(new Date().getFullYear());
  const [pyqShift, setPyqShift] = useState("");
  const [pyqReference, setPyqReference] = useState("");

  const [solutionHint, setSolutionHint] = useState("");
  const [solutionText, setSolutionText] = useState("");
  const [solutionAssets, setSolutionAssets] = useState([]);

  // ---------- UI & Popup state ----------
  const [moreOpen, setMoreOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasting, setPasting] = useState(false);
  const [pasteSummary, setPasteSummary] = useState(null);
  const [dismissedSuggestion, setDismissedSuggestion] = useState("");

  const [dupStatus, setDupStatus] = useState(null);
  const [checkingDup, setCheckingDup] = useState(false);
  const dupRequestRef = useRef(0);

  const [submitting, setSubmitting] = useState(false);
  const [issuesPopup, setIssuesPopup] = useState(null);
  const [savedPopup, setSavedPopup] = useState(null);
  const [duplicatePopup, setDuplicatePopup] = useState(false);
  const [cropJob, setCropJob] = useState(null);

  // Inline "+ Add" popups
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

  // ---------- OCR / bulk import ----------
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrLang, setOcrLang] = useState("eng");
  const [ocrResult, setOcrResult] = useState(null);
  const [selectedCands, setSelectedCands] = useState(() => new Set());
  const [savedCands, setSavedCands] = useState(() => new Set());
  const [bulk, setBulk] = useState({ running: false, done: 0, total: 0 });
  const [bulkSummary, setBulkSummary] = useState(null);

  // ---------- Review / grading ----------
  const [reviewFilter, setReviewFilter] = useState("PENDING_REVIEW");
  const [reviewList, setReviewList] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewBusyId, setReviewBusyId] = useState("");

  const [pendingList, setPendingList] = useState([]);
  const [gradingLoading, setGradingLoading] = useState(false);
  const [activeGrading, setActiveGrading] = useState(null);
  const [marksDraft, setMarksDraft] = useState({});
  const [gradingSaving, setGradingSaving] = useState(false);
  const [gradingOpening, setGradingOpening] = useState("");

  // =====================================================================
  // Catalogue loading (proper error reporting & stale-request guard)
  // =====================================================================
  const loadCatalogue = useCallback(async () => {
    setCatalogueState({ loading: true, error: "" });
    try {
      const [subRes, examRes] = await Promise.all([
        catalogueApi.listSubjects({ isActive: true, limit: 200 }),
        catalogueApi.listExams({ isActive: true, limit: 200 }),
      ]);
      setSubjects(subRes?.data?.subjects || []);
      setExams(examRes?.data?.exams || []);
      setCatalogueState({ loading: false, error: "" });
    } catch (err) {
      setCatalogueState({
        loading: false,
        error: getErrorMessage(err, "Could not load subjects & exams"),
      });
    }
  }, []);

  const loadChapters = useCallback(async (sid) => {
    const requestId = ++chapterRequestRef.current;
    if (!sid) {
      setChapters([]);
      setChaptersState({ loading: false, error: "" });
      return;
    }
    setChaptersState({ loading: true, error: "" });
    try {
      const res = await catalogueApi.listChapters({
        subjectId: sid,
        isActive: true,
        limit: 200,
      });
      if (requestId !== chapterRequestRef.current) return;
      setChapters(res?.data?.chapters || []);
      setChaptersState({ loading: false, error: "" });
    } catch (err) {
      if (requestId !== chapterRequestRef.current) return;
      setChapters([]);
      setChaptersState({
        loading: false,
        error: getErrorMessage(err, "Could not load chapters"),
      });
    }
  }, []);

  useEffect(() => {
    loadCatalogue();
  }, [loadCatalogue]);

  useEffect(() => {
    loadChapters(subjectId);
  }, [subjectId, loadChapters]);

  useEffect(() => {
    editingQuestionIdRef.current = editingQuestionId;
  }, [editingQuestionId]);

  useEffect(() => {
    loadingEditRef.current = loadingEdit;
  }, [loadingEdit]);

  useEffect(() => {
    examsRef.current = exams;
  }, [exams]);

  useEffect(() => {
    isAdminRef.current = isAdmin;
  }, [isAdmin]);

  useEffect(() => {
    if (editingQuestionIdRef.current || loadingEditRef.current || searchParams.get("edit")) {
      if (loadedEditQuestionRef.current && exams.length > 0) {
        setProfileId(inferProfileIdForQuestion(loadedEditQuestionRef.current, exams));
      }
      return;
    }
    setSelectedExamIds(matchExamIds(exams, profile));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s._id === subjectId) || null,
    [subjects, subjectId]
  );

  // Persist lock state in localStorage
  useEffect(() => {
    try {
      if (syllabusLocked) {
        localStorage.setItem(
          LOCK_STORAGE_KEY,
          JSON.stringify({
            locked: true,
            profileId,
            subjectId,
            chapterId,
            topicSlug,
            categorySlug,
          })
        );
      } else {
        localStorage.removeItem(LOCK_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [syllabusLocked, profileId, subjectId, chapterId, topicSlug, categorySlug]);

  const canLockSyllabus =
    domain === "NON_ACADEMIC" ? Boolean(categorySlug) : Boolean(subjectId && chapterId);

  const toggleSyllabusLock = () => {
    if (!syllabusLocked && !canLockSyllabus) {
      setNotice({
        type: "error",
        text:
          domain === "ACADEMIC"
            ? "Select Subject and Chapter first before locking."
            : "Choose a quiz category first before locking.",
      });
      return;
    }
    setSyllabusLocked((prev) => {
      const next = !prev;
      setNotice({
        type: "success",
        text: next
          ? "Exam & syllabus locked — just type questions non-stop!"
          : "Syllabus unlocked — you can change exam, subject, or chapter.",
      });
      return next;
    });
  };

  // Load existing question into Studio for editing
  const loadQuestionForEdit = useCallback(
    async (questionId) => {
      if (!questionId) return;
      loadingEditRef.current = true;
      setLoadingEdit(true);
      setTab("create");
      try {
        const res = await questionApi.getById(questionId, { includeAnswer: true });
        const q = res?.data?.question;
        if (!q) throw new Error("Question not found");

        loadedEditQuestionRef.current = q;
        editingQuestionIdRef.current = q._id;
        setEditingQuestionId(q._id);
        setSyllabusLocked(false);
        setMoreOpen(true);

        setProfileId(inferProfileIdForQuestion(q, examsRef.current));
        if (q.domain === "NON_ACADEMIC") {
          setCategorySlug(q.categorySlug || "pop-culture-fun");
        } else {
          const sid = String(q.subjectId?._id || q.subjectId || "");
          const cid = String(q.chapterId?._id || q.chapterId || "");
          setSubjectId(sid);
          setChapterId(cid);
          setTopicSlug(q.topicSlug || "");
          setClassLevels(q.academic?.classLevels?.length ? q.academic.classLevels : ["11", "12"]);
          setTerm(q.academic?.term || "");
          const eIds = (q.academic?.examIds || []).map((e) => String(e?._id || e)).filter(Boolean);
          setSelectedExamIds(eIds);
        }

        setType(q.type || "SINGLE_CORRECT");
        setDifficulty(q.difficulty || "MEDIUM");
        setNature(q.nature || "");
        setLanguage(q.language || "EN");
        setStatus(q.status || (isAdminRef.current ? "APPROVED" : "DRAFT"));
        setEstimatedTimeSec(q.estimatedTimeSec || 120);
        setTagsInput((q.tags || []).join(", "));

        setStemText(q.content?.text || "");
        setQuestionAssets(q.content?.assets || []);

        if (q.options?.length > 0) {
          setOptions(
            q.options.map((o) => ({
              key: o.key,
              text: o.content?.text || "",
              assets: o.content?.assets || [],
            }))
          );
        } else {
          setOptions(createInitialOptions());
        }

        setCorrectOptions(q.answer?.correctOptions || []);
        const resolvedNumVal = q.answer?.numericValue ?? q.answer?.numericalValue;
        const resolvedMin = q.answer?.numericRange?.min ?? q.answer?.rangeMin;
        const resolvedMax = q.answer?.numericRange?.max ?? q.answer?.rangeMax;
        setNumericValue(
          resolvedNumVal !== null && resolvedNumVal !== undefined
            ? String(resolvedNumVal)
            : ""
        );
        setTolerance(
          q.answer?.tolerance !== null && q.answer?.tolerance !== undefined
            ? String(q.answer.tolerance)
            : ""
        );
        setRangeMin(
          resolvedMin !== null && resolvedMin !== undefined
            ? String(resolvedMin)
            : ""
        );
        setRangeMax(
          resolvedMax !== null && resolvedMax !== undefined
            ? String(resolvedMax)
            : ""
        );
        setUnit(q.answer?.unit || "");
        setAllowDecimal(Boolean(q.numericConfig?.allowDecimal));
        setDecimalPlaces(q.numericConfig?.decimalPlaces ?? 2);
        setAllowNegative(q.numericConfig?.allowNegative ?? true);
        setSubjectiveAnswer(q.answer?.textAnswer || q.answer?.modelAnswerText || "");

        setScoringStrategy(q.marks?.strategy || strategyFor(q.type));
        setPositiveMarks(q.marks?.positive ?? 4);
        setNegativeMarks(q.marks?.negative ?? 0);
        setPartialMarks(q.marks?.partial ?? 0);

        setIsPyq(Boolean(q.source?.isPyq));
        setPyqExamCode(q.source?.examCode || "JEE_MAIN");
        setPyqYear(q.source?.year || new Date().getFullYear());
        setPyqShift(q.source?.shift || "");
        setPyqReference(q.source?.reference || "");

        setSolutionHint(q.solution?.hint || "");
        setSolutionText(q.solution?.content?.text || "");
        setSolutionAssets(q.solution?.content?.assets || []);

        setNotice({ type: "success", text: "Question loaded — edit and press Update Question." });
      } catch (err) {
        setNotice({ type: "error", text: getErrorMessage(err, "Could not load question for editing") });
      } finally {
        loadingEditRef.current = false;
        setLoadingEdit(false);
      }
    },
    []
  );

  const tabParam = searchParams.get("tab");
  useEffect(() => {
    if (tabParam && visibleTabs.some((t) => t.key === tabParam)) setTab(tabParam);
  }, [tabParam, visibleTabs]);

  const editParam = searchParams.get("edit");
  useEffect(() => {
    if (editParam) {
      loadQuestionForEdit(editParam);
      setSearchParams({}, { replace: true });
    }
  }, [editParam, loadQuestionForEdit, setSearchParams]);

  const resetEditMetadata = () => {
    loadedEditQuestionRef.current = null;
    editingQuestionIdRef.current = "";
    setTagsInput("");
    setIsPyq(false);
    setPyqShift("");
    setPyqReference("");
    setMoreOpen(false);
    setNature("CONCEPTUAL");
    setTerm(profile?.term || "");
    setSelectedExamIds(matchExamIds(examsRef.current, profile));
  };

  const cancelEditing = () => {
    setEditingQuestionId("");
    resetEditMetadata();
    resetAfterSave();
    setNotice({ type: "success", text: "Exited edit mode — ready to create a new question." });
  };

  const activeChapter = useMemo(
    () => chapters.find((c) => c._id === chapterId) || null,
    [chapters, chapterId]
  );

  useEffect(() => {
    if (!activeChapter || editingQuestionIdRef.current) return;
    if (activeChapter.classLevels?.length > 0) setClassLevels(activeChapter.classLevels);
    if (!profile.term && activeChapter.term) setTerm(activeChapter.term);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChapter]);

  const visibleSubjects = useMemo(() => {
    const list = filterSubjectsForProfile(subjects, profile, showAllSyllabus);
    if (subjectId && !list.some((s) => s._id === subjectId)) {
      const selected = subjects.find((s) => s._id === subjectId);
      if (selected) return [selected, ...list];
    }
    return list;
  }, [subjects, profile, showAllSyllabus, subjectId]);

  const visibleChapters = useMemo(() => {
    const list = filterChaptersForProfile(chapters, profile, showAllSyllabus);
    if (chapterId && !list.some((c) => c._id === chapterId)) {
      const selected = chapters.find((c) => c._id === chapterId);
      if (selected) return [selected, ...list];
    }
    return list;
  }, [chapters, profile, showAllSyllabus, chapterId]);
  const subjectsFiltered = visibleSubjects.length !== subjects.length;
  const chaptersFiltered = visibleChapters.length !== chapters.length;

  const subjectOptions = useMemo(
    () => visibleSubjects.map((s) => ({ value: s._id, label: s.name, sublabel: s.code })),
    [visibleSubjects]
  );

  const chapterOptions = useMemo(
    () =>
      visibleChapters.map((c) => ({
        value: c._id,
        label: c.title || c.name,
        sublabel: [
          c.classLevels?.length ? `Class ${c.classLevels.join("/")}` : "",
          c.term ? c.term.replace("_", " ") : "",
          c.topics?.length ? `${c.topics.length} topics` : "",
        ]
          .filter(Boolean)
          .join(" • "),
      })),
    [visibleChapters]
  );

  const topicOptions = useMemo(
    () => [
      { value: "", label: "General / Whole Chapter" },
      ...(activeChapter?.topics || []).map((t) => ({ value: t.slug, label: t.title })),
    ],
    [activeChapter]
  );

  // =====================================================================
  // Form snapshot & live intelligence
  // =====================================================================
  const getForm = () => ({
    domain,
    subjectId,
    chapterId,
    topicSlug,
    classLevels,
    examIds: selectedExamIds,
    term,
    categorySlug,
    type,
    difficulty,
    nature,
    language,
    status,
    estimatedTimeSec,
    tagsInput,
    stemText,
    questionAssets,
    options,
    correctOptions,
    numericValue,
    tolerance,
    rangeMin,
    rangeMax,
    unit,
    allowDecimal,
    decimalPlaces,
    allowNegative,
    subjectiveAnswer,
    scoringStrategy,
    positiveMarks,
    negativeMarks,
    partialMarks,
    isPyq,
    pyqExamCode,
    pyqYear,
    pyqShift,
    pyqReference,
    solutionHint,
    solutionText,
    solutionAssets,
  });

  const liveCheck = validateQuestionForm(getForm());
  const readyToSave = liveCheck.errors.length === 0;

  const typeChoices = useMemo(() => {
    const list = [...profile.types];
    if (!list.includes(type)) list.push(type);
    return list;
  }, [profile, type]);

  const typeSuggestion = useMemo(() => {
    const s = suggestQuestionType(stemText, options, type);
    return s && s !== dismissedSuggestion ? s : null;
  }, [stemText, options, type, dismissedSuggestion]);

  // =====================================================================
  // Profile / Type / Preset handlers
  // =====================================================================
  const handleTypeChange = (nextType) => {
    setType(nextType);
    setScoringStrategy(strategyFor(nextType));
    setCorrectOptions((prev) =>
      normalizeCorrectOptions(nextType, prev, options.map((o) => o.key))
    );
    if (
      nextType === "ASSERTION_REASON" &&
      options.every((o) => !o.text.trim() && !(o.assets?.length > 0))
    ) {
      setOptions(createAssertionReasonOptions());
    }
    if (NUMERIC_TYPES.has(nextType)) setAllowDecimal(nextType === "NUMERICAL");
    if (SUBJECTIVE_TYPES.has(nextType)) setNegativeMarks(0);
    if (nextType === "MULTIPLE_CORRECT") setPartialMarks((p) => (Number(p) > 0 ? p : 1));
    else if (!SUBJECTIVE_TYPES.has(nextType)) setPartialMarks(0);
    setDismissedSuggestion("");
  };

  const applyPreset = (preset, { quiet = false } = {}) => {
    handleTypeChange(preset.type);
    setPositiveMarks(preset.positive);
    setNegativeMarks(preset.negative);
    setPartialMarks(preset.partial);
    setScoringStrategy(preset.strategy);
    setEstimatedTimeSec(preset.timeSec);
    setAllowDecimal(preset.type === "NUMERICAL");
    if (!quiet) {
      setNotice({ type: "success", text: `Applied "${preset.label}" preset.` });
    }
  };

  const applyProfile = (id) => {
    const next = PROFILE_BY_ID[id];
    if (!next || next.id === profileId) return;
    setProfileId(id);
    if (editingQuestionIdRef.current) {
      setShowAllSyllabus(false);
      return;
    }
    setClassLevels(next.classLevels);
    setTerm(next.term || "");
    setSelectedExamIds(matchExamIds(exams, next));
    setPyqExamCode(next.pyqExam || "JEE_MAIN");
    setShowAllSyllabus(false);

    const keepType = next.types.includes(type);
    const targetType = keepType ? type : next.defaultType;
    const preset = next.presets.find((p) => p.type === targetType) || next.presets[0];
    if (preset) applyPreset(preset, { quiet: true });
    else if (!keepType) handleTypeChange(targetType);

    if (next.domain === "ACADEMIC") {
      const visible = filterSubjectsForProfile(subjects, next, false);
      if (subjectId && !visible.some((s) => s._id === subjectId)) {
        setSubjectId("");
        setChapterId("");
        setTopicSlug("");
      } else if (chapterId && next.term) {
        const ch = chapters.find((c) => c._id === chapterId);
        if (ch?.term && ch.term !== next.term) {
          setChapterId("");
          setTopicSlug("");
        }
      }
    } else if (!categorySlug) {
      setCategorySlug("pop-culture-fun");
    }
  };

  const applyFormPatch = (patch) => {
    if (patch.type) {
      setType(patch.type);
      setScoringStrategy(strategyFor(patch.type));
      if (NUMERIC_TYPES.has(patch.type)) {
        const n = Number(patch.numericValue);
        setAllowDecimal(patch.type === "NUMERICAL" && Number.isFinite(n) && !Number.isInteger(n));
      }
      if (SUBJECTIVE_TYPES.has(patch.type)) setNegativeMarks(0);
      if (patch.type === "MULTIPLE_CORRECT") setPartialMarks((p) => (Number(p) > 0 ? p : 1));
    }
    if (patch.stemText !== undefined) setStemText(patch.stemText);
    if (patch.options) setOptions(patch.options);
    if (patch.correctOptions) setCorrectOptions(patch.correctOptions);
    if (patch.numericValue !== undefined) setNumericValue(String(patch.numericValue ?? ""));
    if (patch.unit !== undefined) setUnit(patch.unit);
    if (patch.subjectiveAnswer !== undefined) setSubjectiveAnswer(patch.subjectiveAnswer);
    if (patch.solutionText !== undefined) setSolutionText(patch.solutionText);
    if (patch.language) setLanguage(patch.language);
    if (patch.positiveMarks) setPositiveMarks(patch.positiveMarks);
    if (patch.clearAssets) setQuestionAssets([]);
    setDupStatus(null);
    setDismissedSuggestion("");
  };

  // =====================================================================
  // Options & tags helpers
  // =====================================================================
  const toggleCorrectKey = (key) => {
    if (SINGLE_CHOICE_TYPES.has(type)) {
      setCorrectOptions([key]);
    } else {
      setCorrectOptions((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
    }
  };

  const addOption = () => {
    setOptions((prev) =>
      prev.length >= OPTION_KEYS.length
        ? prev
        : [...prev, { key: OPTION_KEYS[prev.length], text: "", assets: [] }]
    );
  };

  const removeLastOption = () => {
    setOptions((prev) => {
      if (prev.length <= 2) return prev;
      const removed = prev[prev.length - 1];
      setCorrectOptions((c) => normalizeCorrectOptions(type, c.filter((k) => k !== removed.key)));
      return prev.slice(0, -1);
    });
  };

  const toggleClassLevel = (lvl) =>
    setClassLevels((prev) => (prev.includes(lvl) ? prev.filter((x) => x !== lvl) : [...prev, lvl]));

  const toggleExamId = (id) =>
    setSelectedExamIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // =====================================================================
  // Catalogue Creation Handlers
  // =====================================================================
  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    setCreatingSub(true);
    try {
      const code = (newSubCode.trim() || makeSubjectCode(newSubName)).toUpperCase();
      const res = await catalogueApi.createSubject({ name: newSubName.trim(), code });
      const created = res?.data?.subject;
      await loadCatalogue();
      if (created?._id) {
        setShowAllSyllabus(true);
        setSubjectId(created._id);
        setChapterId("");
        setTopicSlug("");
      }
      setNotice({
        type: "success",
        text: `Subject "${created?.name || newSubName}" added and selected.`,
      });
      setNewSubName("");
      setNewSubCode("");
      setSubjectModalOpen(false);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not create subject") });
    } finally {
      setCreatingSub(false);
    }
  };

  const openChapterModal = () => {
    setNewChapClass(profile.classLevels?.[0] || "11");
    setNewChapTerm(profile.term || "");
    setChapterModalOpen(true);
  };

  const handleCreateChapter = async (e) => {
    e.preventDefault();
    if (!subjectId || !newChapTitle.trim()) return;
    setCreatingChap(true);
    try {
      const res = await catalogueApi.createChapter({
        subjectId,
        title: newChapTitle.trim(),
        classLevels: newChapClass ? [newChapClass] : [],
        term: newChapTerm || null,
        order: chapters.length + 1,
      });
      const created = res?.data?.chapter;
      if (created?._id) {
        setChapters((prev) => [...prev.filter((c) => c._id !== created._id), created]);
        setChapterId(created._id);
        setTopicSlug("");
      }
      loadChapters(subjectId);
      setNotice({
        type: "success",
        text: `Chapter "${created?.title || newChapTitle}" added and selected.`,
      });
      setNewChapTitle("");
      setChapterModalOpen(false);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not add chapter") });
    } finally {
      setCreatingChap(false);
    }
  };

  const handleCreateTopic = async (e) => {
    e.preventDefault();
    if (!chapterId || !newTopicTitle.trim()) return;
    setCreatingTopic(true);
    try {
      const title = newTopicTitle.trim();
      const res = await catalogueApi.addChapterTopic(chapterId, { title });
      const updated = res?.data?.chapter;
      if (updated?._id) {
        setChapters((prev) =>
          prev.map((c) => (c._id === updated._id ? { ...c, topics: updated.topics } : c))
        );
        const created =
          updated.topics?.find((t) => t.title === title) ||
          updated.topics?.[updated.topics.length - 1];
        if (created?.slug) setTopicSlug(created.slug);
      }
      loadChapters(subjectId);
      setNotice({ type: "success", text: `Topic "${title}" added and selected.` });
      setNewTopicTitle("");
      setTopicModalOpen(false);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not add topic") });
    } finally {
      setCreatingTopic(false);
    }
  };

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
        text: `Syllabus synced: ${d.subjectsSeeded || 10} subjects, ${d.chaptersSeeded || 82} chapters, ${d.examsSeeded || 0} exams.`,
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

  // =====================================================================
  // Automatic debounced duplicate check
  // =====================================================================
  const dupKey = JSON.stringify({
    domain,
    type,
    language,
    stem: stemText.trim(),
    opts: OPTION_BASED_TYPES.has(type) ? options.map((o) => o.text.trim()) : [],
    assets: questionAssets.map((a) => a.publicId),
  });
  const debouncedDupKey = useDebounce(dupKey, 1000);

  useEffect(() => {
    if (tab !== "create" || editingQuestionId) return undefined;
    const hasBody = stemText.trim().length >= 15 || questionAssets.length > 0;
    if (!hasBody) {
      setDupStatus(null);
      return undefined;
    }
    const requestId = ++dupRequestRef.current;
    setCheckingDup(true);
    questionApi
      .checkDuplicate({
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
      })
      .then((res) => {
        if (requestId === dupRequestRef.current) setDupStatus(res?.data || { isDuplicate: false });
      })
      .catch(() => {
        if (requestId === dupRequestRef.current) setDupStatus(null);
      })
      .finally(() => {
        if (requestId === dupRequestRef.current) setCheckingDup(false);
      });
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedDupKey, tab]);

  // =====================================================================
  // Image Crop & Upload
  // =====================================================================
  const openCropper = (file, target, optionIdx = null) => {
    if (file) setCropJob({ file, target, optionIdx });
  };

  const handleCropConfirm = async (croppedFile, dims) => {
    if (!cropJob) return;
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
        sha256: uploaded.sha256 || null,
        phash: uploaded.phash || null,
        ocrText: uploaded.ocrText || "",
        altText:
          cropJob.target === "option"
            ? `Option ${options[cropJob.optionIdx]?.key || ""}`
            : cropJob.target === "solution"
              ? "Solution diagram"
              : "Question diagram",
      };

      if (cropJob.target === "question") setQuestionAssets((prev) => [...prev, assetObj]);
      else if (cropJob.target === "solution") setSolutionAssets((prev) => [...prev, assetObj]);
      else if (cropJob.target === "option" && cropJob.optionIdx !== null) {
        setOptions((prev) =>
          prev.map((o, i) =>
            i === cropJob.optionIdx ? { ...o, assets: [...(o.assets || []), assetObj] } : o
          )
        );
      }
      setCropJob(null);
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Image upload failed") });
    }
  };

  const removeAsset = (target, publicId, optionIdx = null) => {
    if (target === "question") setQuestionAssets((prev) => prev.filter((a) => a.publicId !== publicId));
    else if (target === "solution") setSolutionAssets((prev) => prev.filter((a) => a.publicId !== publicId));
    else if (target === "option" && optionIdx !== null) {
      setOptions((prev) =>
        prev.map((o, i) =>
          i === optionIdx
            ? { ...o, assets: (o.assets || []).filter((a) => a.publicId !== publicId) }
            : o
        )
      );
    }
    // B1: When editing an existing question, defer Cloudinary cleanup until save succeeds
    // (the server runs reference-counted cleanupReplacedAssets on PATCH).
    if (!editingQuestionId) {
      uploadApi.deleteAsset(publicId).catch(() => {});
    }
  };

  // =====================================================================
  // Smart Paste
  // =====================================================================
  const handleSmartPaste = async () => {
    if (!pasteText.trim()) {
      setNotice({ type: "error", text: "Paste a question first — with options & answer if you have them." });
      return;
    }
    setPasting(true);
    setPasteSummary(null);
    try {
      const res = await uploadApi.parsePastedText(pasteText);
      const data = res?.data;
      if (!data?.candidates?.length) {
        setNotice({ type: "error", text: "Could not detect a question in that text." });
        return;
      }
      if (data.mode === "MULTIPLE") {
        setOcrResult({
          fileName: "Pasted text",
          candidateCount: data.candidateCount,
          candidates: data.candidates,
        });
        setSelectedCands(new Set(data.candidates.map((c) => c.index)));
        setSavedCands(new Set());
        setTab("ocr");
        setNotice({
          type: "success",
          text: `Found ${data.candidateCount} questions — review and save them in Bulk Import.`,
        });
        setPasteText("");
        return;
      }
      const cand = data.candidates[0];
      applyFormPatch(candidateToFormPatch(cand));
      setPasteSummary(cand);
      setPasteText("");
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not analyse the pasted text") });
    } finally {
      setPasting(false);
    }
  };

  // =====================================================================
  // Save single question
  // =====================================================================
  const resetAfterSave = () => {
    setStemText("");
    setQuestionAssets([]);
    setSolutionHint("");
    setSolutionText("");
    setSolutionAssets([]);
    setSubjectiveAnswer("");
    setNumericValue("");
    setRangeMin("");
    setRangeMax("");
    setTolerance("");
    setUnit("");
    setDupStatus(null);
    setPasteSummary(null);
    setOptions(type === "ASSERTION_REASON" ? createAssertionReasonOptions() : createInitialOptions());
    setCorrectOptions([]);
  };

  const submitQuestion = async ({ allowDuplicate = false } = {}) => {
    const form = getForm();
    const { errors, warnings } = validateQuestionForm(form);
    if (errors.length > 0) {
      setIssuesPopup({ errors, warnings });
      return;
    }

    setSubmitting(true);
    setDuplicatePopup(false);
    try {
      if (editingQuestionId) {
        const res = await questionApi.update(
          editingQuestionId,
          buildQuestionPayload(form, { allowDuplicate })
        );
        setEditingQuestionId("");
        resetEditMetadata();
        setSavedPopup({
          status: res?.data?.question?.status || status,
          updated: true,
        });
        resetAfterSave();
      } else {
        const res = await questionApi.create(buildQuestionPayload(form, { allowDuplicate }));
        setSavedPopup({ status: res?.data?.question?.status || status, updated: false });
        resetAfterSave();
      }
    } catch (err) {
      const message = getErrorMessage(err, "Could not save question");
      if (err?.response?.status === 409 && /duplicate/i.test(message)) {
        setDuplicatePopup(true);
      } else {
        setNotice({ type: "error", text: message });
      }
    } finally {
      setSubmitting(false);
    }
  };

  // =====================================================================
  // OCR / Bulk import
  // =====================================================================
  const handleOcrFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setNotice({
        type: "error",
        text: "File is larger than 15 MB. Please split the PDF or upload smaller page images.",
      });
      return;
    }
    setNotice({ type: "", text: "" });
    setOcrLoading(true);
    setOcrResult(null);
    setSavedCands(new Set());
    try {
      const res = await uploadApi.parseOcrDocument(file, { lang: ocrLang });
      const data = res?.data || null;
      setOcrResult(data);
      setSelectedCands(new Set((data?.candidates || []).map((c) => c.index)));
      setNotice({
        type: data?.candidateCount ? "success" : "error",
        text: data?.candidateCount
          ? `Found ${data.candidateCount} questions in ${file.name}. Review them below.`
          : data?.warnings?.[0] || "No questions detected. Try a clearer photo or a text-based PDF.",
      });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "OCR extraction failed") });
    } finally {
      setOcrLoading(false);
    }
  };

  const scoringForType = (candType) => {
    const preset = profile.presets.find((p) => p.type === candType);
    if (preset) {
      return {
        positiveMarks: preset.positive,
        negativeMarks: preset.negative,
        partialMarks: preset.partial,
        scoringStrategy: preset.strategy,
        estimatedTimeSec: preset.timeSec,
      };
    }
    return {
      positiveMarks: Number(positiveMarks) || 1,
      negativeMarks: SUBJECTIVE_TYPES.has(candType) ? 0 : Number(negativeMarks) || 0,
      partialMarks: candType === "MULTIPLE_CORRECT" ? 1 : 0,
      scoringStrategy: strategyFor(candType),
      estimatedTimeSec: Number(estimatedTimeSec) || 120,
    };
  };

  const candidateForm = (cand) => {
    const base = getForm();
    const patch = candidateToFormPatch(cand);
    const num = Number(patch.numericValue);
    return {
      ...base,
      ...patch,
      ...scoringForType(patch.type),
      status: "DRAFT",
      tagsInput: "",
      solutionHint: "",
      solutionAssets: [],
      questionAssets: [],
      tolerance: "",
      rangeMin: "",
      rangeMax: "",
      allowDecimal: patch.type === "NUMERICAL" && Number.isFinite(num) && !Number.isInteger(num),
      allowNegative: true,
    };
  };

  const candidateChecks = useMemo(() => {
    const map = {};
    for (const cand of ocrResult?.candidates || []) {
      const { errors } = validateQuestionForm(candidateForm(cand));
      map[cand.index] = errors.filter((m) => !SYLLABUS_ERROR_RE.test(m));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ocrResult, profileId]);

  const toggleCandidate = (index) =>
    setSelectedCands((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const updateOcrCandidate = (index, updatedCand) => {
    setOcrResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        candidates: (prev.candidates || []).map((c) =>
          c.index === index ? { ...c, ...updatedCand, index } : c
        ),
      };
    });
    setNotice({ type: "success", text: `Updated question #${index}.` });
  };

  const removeOcrCandidate = (index) => {
    setOcrResult((prev) => {
      if (!prev) return prev;
      const next = (prev.candidates || []).filter((c) => c.index !== index);
      return { ...prev, candidateCount: next.length, candidates: next };
    });
    setSelectedCands((prev) => {
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  };

  const loadCandidateIntoStudio = (cand) => {
    applyFormPatch(candidateToFormPatch(cand));
    const preset = scoringForType(cand.type);
    setPositiveMarks(preset.positiveMarks);
    setNegativeMarks(preset.negativeMarks);
    setPartialMarks(preset.partialMarks);
    setScoringStrategy(preset.scoringStrategy);
    setEstimatedTimeSec(preset.estimatedTimeSec);
    setPasteSummary(cand);
    setTab("create");
    setNotice({ type: "success", text: "Loaded into Studio — review and save." });
  };

  const saveSelectedCandidates = async () => {
    if (domain === "ACADEMIC" && (!subjectId || !chapterId)) {
      setNotice({
        type: "error",
        text: "Choose Subject and Chapter above first — all saved questions go there.",
      });
      return;
    }
    const list = (ocrResult?.candidates || []).filter(
      (c) => selectedCands.has(c.index) && !savedCands.has(c.index)
    );
    if (list.length === 0) {
      setNotice({ type: "error", text: "Select at least one question to save." });
      return;
    }

    setBulk({ running: true, done: 0, total: list.length });
    const saved = [];
    const skipped = [];

    const validBatch = [];
    for (const cand of list) {
      const form = candidateForm(cand);
      const { errors } = validateQuestionForm(form);
      if (errors.length > 0) {
        skipped.push({ index: cand.index, reason: errors[0] });
        setBulk((b) => ({ ...b, done: b.done + 1 }));
      } else {
        validBatch.push({
          candIndex: cand.index,
          payload: buildQuestionPayload(form, { status: "DRAFT" }),
        });
      }
    }

    const CHUNK_SIZE = 50;
    const runKey = `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    for (let offset = 0; offset < validBatch.length; offset += CHUNK_SIZE) {
      const chunk = validBatch.slice(offset, offset + CHUNK_SIZE);
      try {
        const res = await questionApi.bulkCreate({
          idempotencyKey: `${runKey}-${offset}`,
          items: chunk.map((c) => c.payload),
        });
        const itemsRes = res?.data?.results || [];
        itemsRes.forEach((r, idx) => {
          const candIdx = chunk[idx]?.candIndex;
          if (r.status === "CREATED") {
            saved.push(candIdx);
          } else if (r.status === "DUPLICATE") {
            skipped.push({ index: candIdx, reason: "Duplicate — already in bank" });
          } else {
            skipped.push({ index: candIdx, reason: r.error || "Save failed" });
          }
        });
      } catch (err) {
        const message = getErrorMessage(err, "Bulk save chunk failed");
        chunk.forEach((c) => skipped.push({ index: c.candIndex, reason: message }));
      }
      setBulk((b) => ({ ...b, done: Math.min(b.total, b.done + chunk.length) }));
    }

    setBulk({ running: false, done: 0, total: 0 });
    setSavedCands((prev) => new Set([...prev, ...saved]));
    setSelectedCands((prev) => {
      const next = new Set(prev);
      saved.forEach((i) => next.delete(i));
      return next;
    });
    setBulkSummary({ saved, skipped });
  };

  // =====================================================================
  // Review Queue & Manual Grading
  // =====================================================================
  const loadReviewQueue = useCallback(
    (statusFilter = reviewFilter) => {
      setReviewLoading(true);
      questionApi
        .list({ status: statusFilter, limit: 30, includeAnswer: true })
        .then((res) => setReviewList(res?.data?.questions || []))
        .catch((err) => setNotice({ type: "error", text: getErrorMessage(err) }))
        .finally(() => setReviewLoading(false));
    },
    [reviewFilter]
  );

  const loadPendingGrading = useCallback(() => {
    setGradingLoading(true);
    testApi
      .listPendingGrading({ limit: 30 })
      .then((res) => setPendingList(res?.data?.pendingResults || res?.data?.items || []))
      .catch((err) => setNotice({ type: "error", text: getErrorMessage(err) }))
      .finally(() => setGradingLoading(false));
  }, []);

  useEffect(() => {
    if (tab === "review") loadReviewQueue(reviewFilter);
    if (tab === "grading") loadPendingGrading();
  }, [tab, reviewFilter, loadReviewQueue, loadPendingGrading]);

  const handleReviewDecision = async (questionId, action, reviewNotes = "") => {
    setReviewBusyId(`${questionId}:${action}`);
    try {
      await questionApi.review(questionId, {
        action,
        ...(reviewNotes ? { reviewNotes } : {}),
      });
      setReviewList((prev) => prev.filter((q) => q._id !== questionId));
      setNotice({
        type: "success",
        text: action === "APPROVE" ? "Question approved & published." : "Question rejected.",
      });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Review update failed") });
    } finally {
      setReviewBusyId("");
    }
  };

  const handleDeleteReviewQuestion = async (questionId) => {
    setReviewBusyId(`${questionId}:DELETE`);
    try {
      await questionApi.remove(questionId);
      setReviewList((prev) => prev.filter((q) => q._id !== questionId));
      setNotice({ type: "success", text: "Question deleted permanently." });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not delete question") });
    } finally {
      setReviewBusyId("");
    }
  };

  const openGradingDetail = async (resultItem) => {
    setGradingOpening(resultItem._id);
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
      setActiveGrading({ resultItem, attemptId: resultItem.attemptId, questions: pendingQs });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not inspect attempt") });
    } finally {
      setGradingOpening("");
    }
  };

  const submitManualGrades = async () => {
    if (!activeGrading) return;
    setGradingSaving(true);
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
    } finally {
      setGradingSaving(false);
    }
  };

  // =====================================================================
  // Shared render blocks
  // =====================================================================
  const activeTopicTitle =
    (activeChapter?.topics || []).find((t) => t.slug === topicSlug)?.title || "";

  const lockedBarElement =
    syllabusLocked && canLockSyllabus ? (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-blue-50/70 px-4 py-3 shadow-xs sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <LockIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-[#0B1A4A] sm:text-sm">
              <span className="rounded-full bg-[#0B1A4A] px-2.5 py-0.5 text-[11px] text-white">
                {profile.label}
              </span>
              {domain === "ACADEMIC" ? (
                <span className="truncate">
                  {activeSubject?.name || "Subject"} → {activeChapter?.title || "Chapter"}
                  {activeTopicTitle ? ` • ${activeTopicTitle}` : ""}
                </span>
              ) : (
                <span className="truncate">Category: {categorySlug}</span>
              )}
            </div>
            <p className="text-[11px] font-medium text-emerald-800">
              Syllabus locked — every question you add goes straight here.
            </p>
          </div>
        </div>
        <Button size="xs" variant="outline" icon={UnlockIcon} onClick={toggleSyllabusLock}>
          Unlock / Change
        </Button>
      </div>
    ) : null;

  const profilePickerElement = (
    <section className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
      <div className="mb-3">
        <h2 className="text-base font-extrabold text-[#0B1A4A] sm:text-lg">
          What are you adding questions for?
        </h2>
        <p className="text-xs text-slate-500 sm:text-sm">
          The Studio adapts automatically — question types, marks, and syllabus follow the exam you pick.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {EXAM_PROFILES.map((p) => {
          const active = p.id === profileId;
          const tint = TINT_CLASSES[p.tint];
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyProfile(p.id)}
              aria-pressed={active}
              className={`snap-start shrink-0 rounded-2xl border px-4 py-2.5 text-sm font-extrabold transition-all active:scale-[0.97] ${
                active
                  ? `${tint.active} shadow-md`
                  : "border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50/60"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div
        className={`mt-3 rounded-2xl px-3.5 py-2.5 text-xs font-semibold sm:text-sm ${
          TINT_CLASSES[profile.tint].soft
        }`}
      >
        {profile.tagline}
      </div>
    </section>
  );

  const syllabusPickerElement = (
    <SyllabusSection
      domain={domain}
      profile={profile}
      classLevels={classLevels}
      setClassLevels={setClassLevels}
      categorySlug={categorySlug}
      setCategorySlug={setCategorySlug}
      subjectId={subjectId}
      setSubjectId={setSubjectId}
      chapterId={chapterId}
      setChapterId={setChapterId}
      topicSlug={topicSlug}
      setTopicSlug={setTopicSlug}
      subjectOptions={subjectOptions}
      chapterOptions={chapterOptions}
      topicOptions={topicOptions}
      chapters={chapters}
      activeChapter={activeChapter}
      catalogueState={catalogueState}
      chaptersState={chaptersState}
      subjectsFiltered={subjectsFiltered}
      chaptersFiltered={chaptersFiltered}
      showAllSyllabus={showAllSyllabus}
      setShowAllSyllabus={setShowAllSyllabus}
      onRetryCatalogue={loadCatalogue}
      onRetryChapters={() => loadChapters(subjectId)}
      onOpenSubjectModal={() => setSubjectModalOpen(true)}
      onOpenChapterModal={openChapterModal}
      onOpenTopicModal={() => setTopicModalOpen(true)}
    />
  );

  const pasteTypeLabel = pasteSummary ? TYPE_META[pasteSummary.type]?.label || pasteSummary.type : "";

  return (
    <div className="animate-fade-up space-y-5 pb-4">
      <Toast type={notice.type} text={notice.text} onClose={() => setNotice({ type: "", text: "" })} />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">Question Studio</h1>
          <p className="text-xs text-fg-muted sm:text-sm">Write, import, review and grade questions.</p>
        </div>
        <Button
          variant="warn"
          size="sm"
          icon={SparklesIcon}
          loading={seedingSyllabus}
          loadingText="Syncing..."
          onClick={handleSyncOfficialSyllabus}
        >
          Sync Official Syllabus
        </Button>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 lg:flex">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-b-4 px-2 py-2 text-xs font-bold transition-colors lg:flex-1 ${
                active ? "border-primary bg-primary-soft text-primary" : "border-line bg-surface text-fg-muted hover:text-fg"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ============================ TAB 1: CREATE ============================ */}
      {tab === "create" && (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion();
          }}
          className="space-y-4"
        >
          {loadingEdit && (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 py-3 text-sm font-bold text-blue-800">
              <Spinner className="h-4 w-4 text-blue-600" />
              <span>Loading question into Studio...</span>
            </div>
          )}

          {editingQuestionId && (() => {
            const loadedQ = loadedEditQuestionRef.current;
            const resolvedSubjectName =
              activeSubject?.name || loadedQ?.subjectId?.name || "";
            const resolvedChapterTitle =
              activeChapter?.title || loadedQ?.chapterId?.title || "";
            const resolvedExamNames = selectedExamIds.map((eid) => {
              const fromList = exams.find((ex) => String(ex._id) === String(eid));
              if (fromList) return fromList.name;
              const fromLoaded = (loadedQ?.academic?.examIds || []).find(
                (ex) => String(ex?._id || ex) === String(eid)
              );
              return fromLoaded?.name || eid;
            });
            const parsedTags = String(tagsInput || "")
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean);

            return (
              <div
                data-testid="edit-metadata-summary"
                className="space-y-2.5 rounded-2xl border border-blue-300 bg-blue-50/90 px-4 py-3 text-sm text-blue-950"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    <EditIcon className="h-4 w-4 text-blue-600" />
                    <span>Editing existing question</span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-blue-800 ring-1 ring-blue-200">
                      {status}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                      {TYPE_META[type]?.short || type}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                      {difficulty} • {language}
                    </span>
                  </div>
                  <Button size="xs" variant="outline" onClick={cancelEditing}>
                    Cancel Edit
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  {domain === "ACADEMIC" ? (
                    <>
                      <span className="rounded-lg bg-white/90 px-2 py-1 font-semibold text-slate-700 ring-1 ring-blue-200/80">
                        {resolvedSubjectName || "No Subject"}
                        {resolvedChapterTitle ? ` / ${resolvedChapterTitle}` : ""}
                      </span>
                      {resolvedExamNames.length > 0 ? (
                        resolvedExamNames.map((name, idx) => (
                          <span
                            key={`${name}-${idx}`}
                            className="rounded-lg bg-indigo-100 px-2 py-1 font-bold text-indigo-800"
                          >
                            Exam: {name}
                          </span>
                        ))
                      ) : (
                        <span className="rounded-lg bg-amber-100 px-2 py-1 font-bold text-amber-800">
                          No exam tagged
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="rounded-lg bg-fuchsia-100 px-2 py-1 font-bold text-fuchsia-800">
                      Category: {categorySlug}
                    </span>
                  )}

                  {isPyq && (
                    <span className="rounded-lg bg-purple-100 px-2 py-1 font-bold text-purple-800">
                      PYQ: {pyqExamCode} {pyqYear}
                      {pyqShift ? ` (${pyqShift})` : ""}
                    </span>
                  )}

                  {parsedTags.length > 0 ? (
                    parsedTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg bg-emerald-100 px-2 py-1 font-semibold text-emerald-800"
                      >
                        #{tag}
                      </span>
                    ))
                  ) : (
                    <span className="rounded-lg bg-white/80 px-2 py-1 font-medium text-slate-500 ring-1 ring-slate-200">
                      No tags
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          {lockedBarElement || profilePickerElement}

          {/* Smart Paste */}
          <Collapsible
            open={pasteOpen}
            onToggle={() => setPasteOpen((v) => !v)}
            title="Smart Paste"
            subtitle="Paste any question (EN or বাংলা) — type, options, answer & solution auto-fill"
            badge={
              <span className="hidden rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 sm:inline">
                Auto-fill
              </span>
            }
          >
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={
                "1. Which gas is most abundant in air?\n(A) Oxygen\n(B) Nitrogen\n(C) Argon\n(D) CO2\nAns: B"
              }
              className={`${inputCls} font-mono text-sm`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="navy"
                icon={SparklesIcon}
                loading={pasting}
                loadingText="Analysing..."
                onClick={handleSmartPaste}
                disabled={!pasteText.trim()}
              >
                Analyse &amp; Fill
              </Button>
              {pasteText && (
                <Button variant="ghost" size="sm" onClick={() => setPasteText("")}>
                  Clear
                </Button>
              )}
              <span className="text-xs text-slate-500">
                Pasting multiple numbered questions sends them to Bulk Import automatically.
              </span>
            </div>

            {pasteSummary && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50/60 p-3.5">
                <p className="text-sm font-bold text-violet-900">Detected &amp; filled in below</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-bold">
                  <span className="rounded-full bg-white px-2.5 py-1 text-violet-700">
                    {pasteTypeLabel}
                  </span>
                  {pasteSummary.options?.length > 0 && (
                    <span className="rounded-full bg-white px-2.5 py-1 text-slate-700">
                      {pasteSummary.options.length} options
                    </span>
                  )}
                  {pasteSummary.correctOptions?.length > 0 ? (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
                      Answer: {pasteSummary.correctOptions.join(", ")}
                    </span>
                  ) : (
                    (OPTION_BASED_TYPES.has(pasteSummary.type || "SINGLE_CORRECT") ||
                      pasteSummary.type === "TRUE_FALSE") && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">
                        Answer needed
                      </span>
                    )
                  )}
                  {pasteSummary.numericValue !== null && pasteSummary.numericValue !== undefined && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
                      Answer: {pasteSummary.numericValue}
                    </span>
                  )}
                  <span className="rounded-full bg-white px-2.5 py-1 text-slate-700">
                    {pasteSummary.language}
                  </span>
                </div>
                {pasteSummary.warnings?.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs font-semibold text-amber-800">
                    {pasteSummary.warnings.map((w) => (
                      <li key={w} className="flex items-start gap-1.5">
                        <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Collapsible>

          {/* Step 1: Syllabus (hidden into compact locked bar when locked) */}
          {!lockedBarElement && (
            <SectionCard
              step={1}
              title={domain === "ACADEMIC" ? "Where does it belong?" : "Pick a category"}
              subtitle={
                domain === "ACADEMIC"
                  ? "Subject → Chapter → Topic"
                  : "Non-academic questions are grouped cleanly by category"
              }
              right={
                <Button
                  size="xs"
                  variant={canLockSyllabus ? "soft" : "outline"}
                  icon={LockIcon}
                  disabled={!canLockSyllabus}
                  onClick={toggleSyllabusLock}
                >
                  Lock Subject
                </Button>
              }
            >
              {syllabusPickerElement}
            </SectionCard>
          )}

          {/* Step 2: Question */}
          <SectionCard
            step={2}
            title="Write the question"
            subtitle="Natural math (a/b, x^2, sqrt(x), π) converts to LaTeX automatically"
          >
            <div>
              <p className={labelCls}>Question Type ({profile.label})</p>
              <div className="flex flex-wrap gap-2">
                {typeChoices.map((t) => (
                  <Chip key={t} active={type === t} onClick={() => handleTypeChange(t)}>
                    {TYPE_META[t]?.label || t}
                  </Chip>
                ))}
              </div>
              <p className="mt-1 text-[11px] font-medium text-slate-500">{TYPE_META[type]?.hint}</p>
            </div>

            {typeSuggestion && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <SparklesIcon className="h-4 w-4 shrink-0 text-amber-600" />
                <span className="min-w-0 flex-1 font-semibold">
                  This looks like <b>{TYPE_META[typeSuggestion]?.label}</b>. Switch type?
                </span>
                <Button size="xs" variant="warn" onClick={() => handleTypeChange(typeSuggestion)}>
                  Switch
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setDismissedSuggestion(typeSuggestion)}
                >
                  Keep
                </Button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {LATEX_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setStemText((prev) => prev + s.code)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold text-[#0B1A4A] transition-all hover:border-blue-400 hover:bg-blue-50 active:scale-95"
                >
                  {s.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStemText((prev) => convertNaturalMathToLatex(prev))}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white transition-all hover:bg-blue-700 active:scale-95"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
                To LaTeX
              </button>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className={`${labelCls} mb-0`}>Question text</label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 transition-all hover:bg-blue-100 active:scale-95">
                    <ImageIcon className="h-4 w-4" />
                    <span>Add image</span>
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
                  rows={5}
                  value={stemText}
                  onChange={(e) => setStemText(e.target.value)}
                  placeholder="e.g. Find the value of (x+1)/(x-1) + x² + sqrt(2) when x = 3."
                  className={inputCls}
                />
                <div className="mt-1.5 min-h-5 text-xs font-bold">
                  {checkingDup ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-500">
                      <Spinner className="h-3.5 w-3.5" /> Checking for duplicates...
                    </span>
                  ) : dupStatus ? (
                    <div className="space-y-2">
                      {dupStatus.isDuplicate ? (
                        <span className="text-red-700">
                          Already in the Question Bank — avoid saving it twice.
                        </span>
                      ) : (
                        <span className="text-emerald-700">No exact text duplicate found.</span>
                      )}
                      {Array.isArray(dupStatus.possibleImageDuplicates) &&
                        dupStatus.possibleImageDuplicates.length > 0 && (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-amber-950 space-y-2">
                            <p className="text-xs font-extrabold">
                              Possible Image Duplicate ({dupStatus.possibleImageDuplicates[0].similarity}%{" "}
                              {dupStatus.possibleImageDuplicates[0].matchType === "IMAGE_OCR_TEXT"
                                ? "OCR text match"
                                : "visual similarity"}
                              ) — review side by side (saving is not blocked):
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2 text-[11px] font-medium">
                              <div className="rounded-lg border border-amber-200 bg-white p-2 text-slate-800">
                                <p className="text-[10px] font-extrabold uppercase text-slate-500">Incoming Question</p>
                                <p className="mt-0.5 line-clamp-3">{stemText.trim() || "(Image-based question)"}</p>
                              </div>
                              <div className="rounded-lg border border-amber-200 bg-white p-2 text-slate-800">
                                <p className="text-[10px] font-extrabold uppercase text-slate-500">Existing Match in Bank</p>
                                <p className="mt-0.5 line-clamp-3">
                                  {dupStatus.possibleImageDuplicates[0].preview || "(Image-based question)"}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Live preview
                </p>
                <div className="mt-2.5 overflow-x-auto break-words text-base leading-relaxed text-slate-900">
                  <MathText text={stemText || "Your question appears here as you type..."} />
                </div>
                {questionAssets.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {questionAssets.map((a) => (
                      <div key={a.publicId} className="relative">
                        <img
                          src={a.secureUrl}
                          alt={a.altText}
                          className="h-24 max-w-full rounded-xl border border-slate-200 bg-white object-contain"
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
          </SectionCard>

          {/* Step 3: Answer */}
          <SectionCard
            step={3}
            tone="green"
            title="Set the answer"
            subtitle={
              OPTION_BASED_TYPES.has(type)
                ? SINGLE_CHOICE_TYPES.has(type)
                  ? "Tap the letter of the 1 correct option"
                  : "Tap every correct option"
                : NUMERIC_TYPES.has(type)
                  ? "Enter exact value, tolerance or range"
                  : type === "TRUE_FALSE"
                    ? "Choose True or False"
                    : "Write the model answer used for grading"
            }
          >
            <AnswerSection
              type={type}
              options={options}
              setOptions={setOptions}
              correctOptions={correctOptions}
              setCorrectOptions={setCorrectOptions}
              toggleCorrectKey={toggleCorrectKey}
              addOption={addOption}
              removeLastOption={removeLastOption}
              openCropper={openCropper}
              removeAsset={removeAsset}
              numericValue={numericValue}
              setNumericValue={setNumericValue}
              tolerance={tolerance}
              setTolerance={setTolerance}
              rangeMin={rangeMin}
              setRangeMin={setRangeMin}
              rangeMax={rangeMax}
              setRangeMax={setRangeMax}
              unit={unit}
              setUnit={setUnit}
              allowDecimal={allowDecimal}
              setAllowDecimal={setAllowDecimal}
              decimalPlaces={decimalPlaces}
              setDecimalPlaces={setDecimalPlaces}
              allowNegative={allowNegative}
              setAllowNegative={setAllowNegative}
              subjectiveAnswer={subjectiveAnswer}
              setSubjectiveAnswer={setSubjectiveAnswer}
            />
          </SectionCard>

          {/* Step 4 + Collapsible More Options */}
          <CreateQuestionExtras
            domain={domain}
            profile={profile}
            applyPreset={applyPreset}
            scoringStrategy={scoringStrategy}
            setScoringStrategy={setScoringStrategy}
            positiveMarks={positiveMarks}
            setPositiveMarks={setPositiveMarks}
            negativeMarks={negativeMarks}
            setNegativeMarks={setNegativeMarks}
            partialMarks={partialMarks}
            setPartialMarks={setPartialMarks}
            solutionHint={solutionHint}
            setSolutionHint={setSolutionHint}
            solutionText={solutionText}
            setSolutionText={setSolutionText}
            solutionAssets={solutionAssets}
            openCropper={openCropper}
            removeAsset={removeAsset}
            moreOpen={moreOpen}
            setMoreOpen={setMoreOpen}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            nature={nature}
            setNature={setNature}
            language={language}
            setLanguage={setLanguage}
            term={term}
            setTerm={setTerm}
            classLevels={classLevels}
            toggleClassLevel={toggleClassLevel}
            exams={exams}
            selectedExamIds={selectedExamIds}
            toggleExamId={toggleExamId}
            estimatedTimeSec={estimatedTimeSec}
            setEstimatedTimeSec={setEstimatedTimeSec}
            tagsInput={tagsInput}
            setTagsInput={setTagsInput}
            isPyq={isPyq}
            setIsPyq={setIsPyq}
            pyqExamCode={pyqExamCode}
            setPyqExamCode={setPyqExamCode}
            pyqYear={pyqYear}
            setPyqYear={setPyqYear}
            pyqShift={pyqShift}
            setPyqShift={setPyqShift}
            pyqReference={pyqReference}
            setPyqReference={setPyqReference}
          />

          {/* Sticky Save Bar */}
          <div className="sticky bottom-[76px] z-20 rounded-3xl border border-slate-200/90 bg-white/95 p-3.5 shadow-[0_-8px_28px_rgba(11,26,74,0.12)] sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-48">
                  <PopupSelect
                    value={status}
                    onChange={setStatus}
                    options={isAdmin ? STATUS_OPTIONS : STATUS_OPTIONS.filter((o) => o.value !== "APPROVED")}
                    placeholder="Save status"
                  />
                </div>
                <Button
                  size="sm"
                  variant={readyToSave ? "soft" : "warn"}
                  icon={readyToSave ? CheckCircleIcon : AlertTriangleIcon}
                  onClick={() => setIssuesPopup(liveCheck)}
                >
                  {readyToSave
                    ? "Ready to save"
                    : `${liveCheck.errors.length} issue${liveCheck.errors.length > 1 ? "s" : ""}`}
                </Button>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                icon={PlusIcon}
                loading={submitting}
                loadingText={editingQuestionId ? "Updating question..." : "Saving question..."}
                className="w-full sm:w-auto sm:min-w-[190px]"
              >
                {editingQuestionId ? "Update Question" : "Save Question"}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* ============================ TAB 2: BULK IMPORT ============================ */}
      {tab === "ocr" && (
        <BulkImportTab
          profilePicker={profilePickerElement}
          syllabusPicker={syllabusPickerElement}
          lockedBar={lockedBarElement}
          domain={domain}
          ocrLang={ocrLang}
          setOcrLang={setOcrLang}
          ocrLoading={ocrLoading}
          ocrResult={ocrResult}
          handleOcrFileChange={handleOcrFileChange}
          selectedCands={selectedCands}
          setSelectedCands={setSelectedCands}
          savedCands={savedCands}
          candidateChecks={candidateChecks}
          toggleCandidate={toggleCandidate}
          loadCandidateIntoStudio={loadCandidateIntoStudio}
          onUpdateCandidate={updateOcrCandidate}
          onRemoveCandidate={removeOcrCandidate}
          bulk={bulk}
          saveSelectedCandidates={saveSelectedCandidates}
        />
      )}

      {/* ============================ TAB 2B: CODE UPLOAD ============================ */}
      {tab === "code" && (
        <CodeImportTab
          subjects={subjects}
          exams={exams}
          onNotice={(type, text) => setNotice({ type, text })}
          onCatalogueChanged={() => { loadCatalogue(); if (subjectId) loadChapters(subjectId); }}
          onImported={() => {}}
        />
      )}

      {/* ============================ TAB 3: REVIEW ============================ */}
      {tab === "review" && (
        <ReviewQueueTab
          reviewList={reviewList}
          reviewLoading={reviewLoading}
          reviewFilter={reviewFilter}
          setReviewFilter={setReviewFilter}
          reviewBusyId={reviewBusyId}
          isAdmin={isAdmin}
          onRefresh={() => loadReviewQueue(reviewFilter)}
          onReviewDecision={handleReviewDecision}
          onEditQuestion={loadQuestionForEdit}
          onDeleteQuestion={handleDeleteReviewQuestion}
        />
      )}

      {/* ============================ TAB 4: GRADING ============================ */}
      {tab === "grading" && (
        <GradingTab
          pendingList={pendingList}
          gradingLoading={gradingLoading}
          activeGrading={activeGrading}
          setActiveGrading={setActiveGrading}
          marksDraft={marksDraft}
          setMarksDraft={setMarksDraft}
          gradingSaving={gradingSaving}
          gradingOpening={gradingOpening}
          onOpenGradingDetail={openGradingDetail}
          onSubmitManualGrades={submitManualGrades}
        />
      )}


      {/* ============================ TAB 5: MANAGE (ADMIN POWER SUITE) ============================ */}
      {tab === "manage" && isAdmin && (
        <AdminManageTab
          currentUserId={user?.id}
          subjects={subjects}
          onReloadCatalogue={loadCatalogue}
          onNotice={setNotice}
        />
      )}

      {/* ============================ POPUPS ============================ */}
      <Modal
        open={Boolean(issuesPopup)}
        onClose={() => setIssuesPopup(null)}
        title={issuesPopup?.errors?.length ? "Fix these before saving" : "All good"}
        subtitle={
          issuesPopup?.errors?.length
            ? `${issuesPopup.errors.length} item${issuesPopup.errors.length > 1 ? "s" : ""} need your attention`
            : "No blocking issues found"
        }
        icon={issuesPopup?.errors?.length ? AlertTriangleIcon : CheckCircleIcon}
        tone={issuesPopup?.errors?.length ? "amber" : "green"}
        footer={
          <Button variant="navy" onClick={() => setIssuesPopup(null)}>
            Got it
          </Button>
        }
      >
        <ul className="space-y-2">
          {(issuesPopup?.errors || []).map((m) => (
            <li
              key={m}
              className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-800"
            >
              <XCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{m}</span>
            </li>
          ))}
          {(issuesPopup?.warnings || []).map((m) => (
            <li
              key={m}
              className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"
            >
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{m}</span>
            </li>
          ))}
          {!issuesPopup?.errors?.length && !issuesPopup?.warnings?.length && (
            <li className="text-sm text-slate-600">
              Everything looks complete. Press &ldquo;Save Question&rdquo;.
            </li>
          )}
        </ul>
      </Modal>

      <Modal
        open={Boolean(savedPopup)}
        onClose={() => setSavedPopup(null)}
        title={savedPopup?.updated ? "Question updated!" : "Question saved!"}
        subtitle={`Status: ${savedPopup?.status || ""}`}
        icon={CheckCircleIcon}
        tone="green"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setSavedPopup(null);
                setTab("review");
              }}
            >
              Open Review
            </Button>
            <Button variant="success" icon={PlusIcon} onClick={() => setSavedPopup(null)}>
              Add next question
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Your exam, subject, chapter, topic and marks are kept — just write the next question.
        </p>
      </Modal>

      <Modal
        open={duplicatePopup}
        onClose={() => setDuplicatePopup(false)}
        title="Looks like a duplicate"
        subtitle="A question with identical content already exists"
        icon={AlertTriangleIcon}
        tone="amber"
        footer={
          <>
            <Button variant="outline" onClick={() => setDuplicatePopup(false)}>
              Go back &amp; edit
            </Button>
            <Button
              variant="warn"
              loading={submitting}
              loadingText="Saving..."
              onClick={() => submitQuestion({ allowDuplicate: true })}
            >
              Save anyway
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Saving the same question twice can show it to students more than once. Save only if this
          is a deliberate variation.
        </p>
      </Modal>

      <Modal
        open={Boolean(bulkSummary)}
        onClose={() => setBulkSummary(null)}
        title="Import finished"
        subtitle={`${bulkSummary?.saved?.length || 0} saved • ${bulkSummary?.skipped?.length || 0} skipped`}
        icon={bulkSummary?.skipped?.length ? AlertTriangleIcon : CheckCircleIcon}
        tone={bulkSummary?.skipped?.length ? "amber" : "green"}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setBulkSummary(null);
                setTab("review");
              }}
            >
              Open Review
            </Button>
            <Button variant="navy" onClick={() => setBulkSummary(null)}>
              Done
            </Button>
          </>
        }
      >
        {bulkSummary?.skipped?.length > 0 ? (
          <ul className="space-y-2">
            {bulkSummary.skipped.map((s) => (
              <li
                key={s.index}
                className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900"
              >
                Question #{s.index}: {s.reason}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600">All selected questions were saved as drafts.</p>
        )}
      </Modal>

      <CatalogueModals
        subjects={subjects}
        subjectId={subjectId}
        activeChapter={activeChapter}
        subjectModalOpen={subjectModalOpen}
        setSubjectModalOpen={setSubjectModalOpen}
        newSubName={newSubName}
        setNewSubName={setNewSubName}
        newSubCode={newSubCode}
        setNewSubCode={setNewSubCode}
        creatingSub={creatingSub}
        onCreateSubject={handleCreateSubject}
        chapterModalOpen={chapterModalOpen}
        setChapterModalOpen={setChapterModalOpen}
        newChapTitle={newChapTitle}
        setNewChapTitle={setNewChapTitle}
        newChapClass={newChapClass}
        setNewChapClass={setNewChapClass}
        newChapTerm={newChapTerm}
        setNewChapTerm={setNewChapTerm}
        creatingChap={creatingChap}
        onCreateChapter={handleCreateChapter}
        topicModalOpen={topicModalOpen}
        setTopicModalOpen={setTopicModalOpen}
        newTopicTitle={newTopicTitle}
        setNewTopicTitle={setNewTopicTitle}
        creatingTopic={creatingTopic}
        onCreateTopic={handleCreateTopic}
      />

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
