import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { useDebounce } from "../../../hooks/useDebounce.js";
import { passageApi } from "../../../services/passage.api.js";
import { questionApi } from "../../../services/question.api.js";
import { catalogueApi } from "../../../services/catalogue.api.js";
import { uploadApi } from "../../../services/upload.api.js";
import { getErrorMessage } from "../../../utils/format.js";
import { PYQ_EXAM_OPTIONS, formatPyqBadgeText, isPyqSource } from "../../../utils/pyq.js";
import MathText from "../../../components/common/MathText.jsx";
import PopupSelect from "../../../components/ui/PopupSelect.jsx";
import DiagramImage from "../../../components/ui/DiagramImage.jsx";
import ImageCropModal from "../../../components/ui/ImageCropModal.jsx";
import {
  Card,
  Badge,
  Button,
  Field,
  Input,
  Textarea,
  Sheet,
  Skeleton,
  EmptyState,
  ErrorState,
  ConfirmDialog,
} from "../../../components/ui/index.js";
import {
  BookOpenIcon,
  PlusIcon,
  TrashIcon,
  SearchIcon,
  ImageIcon,
  CloseIcon,
  ChevronDownIcon,
  EditIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
} from "../../../components/ui/Icons.jsx";

const DIFFICULTY_OPTIONS = [
  { value: "", label: "All Difficulties" },
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

const FORM_DIFFICULTY_OPTIONS = [
  { value: "EASY", label: "Easy" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HARD", label: "Hard" },
];

const LANGUAGE_OPTIONS = [
  { value: "", label: "All Languages" },
  { value: "EN", label: "English (EN)" },
  { value: "BN", label: "বাংলা (BN)" },
];

const FORM_LANGUAGE_OPTIONS = [
  { value: "EN", label: "English (EN)" },
  { value: "BN", label: "বাংলা (BN)" },
];

const QUESTION_TYPE_OPTIONS = [
  { value: "SINGLE_CORRECT", label: "Single Correct (MCQ)" },
  { value: "MULTIPLE_CORRECT", label: "Multiple Correct" },
  { value: "INTEGER", label: "Integer" },
  { value: "NUMERICAL", label: "Numerical" },
  { value: "TRUE_FALSE", label: "True / False" },
  { value: "SHORT_ANSWER", label: "Short Answer" },
  { value: "LONG_ANSWER", label: "Long Answer" },
];

const PYQ_FORM_EXAM_OPTIONS = PYQ_EXAM_OPTIONS.filter((o) => o.value !== "");

const DIFFICULTY_TONE = {
  EASY: "success",
  MEDIUM: "warning",
  HARD: "danger",
};

const EMPTY_FILTERS = {
  search: "",
  subjectId: "",
  chapterId: "",
  difficulty: "",
  language: "",
};

const EMPTY_FORM = {
  title: "",
  bodyText: "",
  subjectId: "",
  chapterId: "",
  difficulty: "MEDIUM",
  language: "EN",
  tagsInput: "",
  translationGroupId: "",
  assets: [],
};

const DEFAULT_MCQ_OPTIONS = () => [
  { key: "A", text: "" },
  { key: "B", text: "" },
  { key: "C", text: "" },
  { key: "D", text: "" },
];

const createEmptyQuestionForm = (passage, nextOrder = 1, isAdmin = false) => ({
  type: "SINGLE_CORRECT",
  passageOrder: nextOrder,
  subjectId: passage?.subjectId?._id || passage?.subjectId || "",
  chapterId: passage?.chapterId?._id || passage?.chapterId || "",
  difficulty: passage?.difficulty || "MEDIUM",
  language: passage?.language || "EN",
  text: "",
  assets: [],
  options: DEFAULT_MCQ_OPTIONS(),
  correctOptions: [],
  numericValue: "",
  tolerance: "",
  unit: "",
  textAnswer: "",
  positiveMarks: 4,
  negativeMarks: 1,
  solutionText: "",
  hint: "",
  isPyq: false,
  pyqExamCode: "JEE_ADV",
  pyqYear: String(new Date().getFullYear()),
  pyqShift: "",
  status: isAdmin ? "APPROVED" : "PENDING_REVIEW",
});

export default function AdminPassagesPage() {
  const { isAdmin, user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [passages, setPassages] = useState([]);
  const [totalPassages, setTotalPassages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Catalogue for smart Subject / Chapter linking & filtering
  const [subjects, setSubjects] = useState([]);
  const [filterChapters, setFilterChapters] = useState([]);
  const [formChapters, setFormChapters] = useState([]);
  const [qFormChapters, setQFormChapters] = useState([]);

  // Filters
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const debouncedSearch = useDebounce(filters.search, 350);

  // Passage editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Add Question to Passage sheet state
  const [qTargetPassage, setQTargetPassage] = useState(null);
  const [qForm, setQForm] = useState(() => createEmptyQuestionForm(null, 1, false));
  const [savingQuestion, setSavingQuestion] = useState(false);

  // Shared cropper (target: "passage" | "question")
  const [cropJob, setCropJob] = useState(null);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Linked questions drawer per passage card + per-question answer reveal
  const [expandedId, setExpandedId] = useState(null);
  const [linkedMap, setLinkedMap] = useState({});
  const [loadingLinkedId, setLoadingLinkedId] = useState(null);
  const [revealedLinkedIds, setRevealedLinkedIds] = useState(() => new Set());

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    catalogueApi
      .listSubjects({ isActive: true, limit: 100 })
      .then((res) => setSubjects(res?.data?.subjects || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!filters.subjectId) {
      setFilterChapters([]);
      return;
    }
    catalogueApi
      .listChapters({ subjectId: filters.subjectId, limit: 200 })
      .then((res) => setFilterChapters(res?.data?.chapters || []))
      .catch(() => setFilterChapters([]));
  }, [filters.subjectId]);

  useEffect(() => {
    if (!form.subjectId) {
      setFormChapters([]);
      return;
    }
    catalogueApi
      .listChapters({ subjectId: form.subjectId, limit: 200 })
      .then((res) => setFormChapters(res?.data?.chapters || []))
      .catch(() => setFormChapters([]));
  }, [form.subjectId]);

  useEffect(() => {
    if (!qForm.subjectId) {
      setQFormChapters([]);
      return;
    }
    catalogueApi
      .listChapters({ subjectId: qForm.subjectId, limit: 200 })
      .then((res) => setQFormChapters(res?.data?.chapters || []))
      .catch(() => setQFormChapters([]));
  }, [qForm.subjectId]);

  const subjectFilterOptions = useMemo(
    () => [
      { value: "", label: "All Subjects" },
      ...subjects.map((s) => ({ value: s._id, label: s.name, sublabel: s.code })),
    ],
    [subjects]
  );

  const chapterFilterOptions = useMemo(
    () => [
      { value: "", label: filters.subjectId ? "All Chapters" : "Select Subject First" },
      ...filterChapters.map((c) => ({ value: c._id, label: c.title })),
    ],
    [filterChapters, filters.subjectId]
  );

  const formSubjectOptions = useMemo(
    () => [
      { value: "", label: "No Subject (General)" },
      ...subjects.map((s) => ({ value: s._id, label: s.name, sublabel: s.code })),
    ],
    [subjects]
  );

  const formChapterOptions = useMemo(
    () => [
      { value: "", label: form.subjectId ? "No Specific Chapter" : "Select Subject First" },
      ...formChapters.map((c) => ({ value: c._id, label: c.title })),
    ],
    [formChapters, form.subjectId]
  );

  const qSubjectOptions = useMemo(
    () => [
      { value: "", label: "Select Subject *" },
      ...subjects.map((s) => ({ value: s._id, label: s.name, sublabel: s.code })),
    ],
    [subjects]
  );

  const qChapterOptions = useMemo(
    () => [
      { value: "", label: qForm.subjectId ? "Select Chapter *" : "Select Subject First" },
      ...qFormChapters.map((c) => ({ value: c._id, label: c.title })),
    ],
    [qFormChapters, qForm.subjectId]
  );

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.subjectId ||
      filters.chapterId ||
      filters.difficulty ||
      filters.language
  );

  const loadPassages = useCallback(() => {
    setLoading(true);
    setError("");
    const params = { limit: 50 };
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (filters.subjectId) params.subjectId = filters.subjectId;
    if (filters.chapterId) params.chapterId = filters.chapterId;
    if (filters.difficulty) params.difficulty = filters.difficulty;
    if (filters.language) params.language = filters.language;

    passageApi
      .list(params)
      .then((res) => {
        const list = res?.data?.passages || res?.data?.items || [];
        setPassages(list);
        setTotalPassages(res?.meta?.total ?? list.length);
      })
      .catch((err) => setError(getErrorMessage(err, "Could not load passages")))
      .finally(() => setLoading(false));
  }, [
    debouncedSearch,
    filters.subjectId,
    filters.chapterId,
    filters.difficulty,
    filters.language,
  ]);

  useEffect(() => {
    loadPassages();
  }, [loadPassages]);

  const fetchLinkedQuestions = useCallback(
    async (passageId) => {
      setLoadingLinkedId(passageId);
      try {
        const res = await passageApi.getById(passageId, {
          includeQuestions: true,
          includeAnswer: true,
        });
        const qs = res?.data?.passage?.questions || [];
        setLinkedMap((prev) => ({ ...prev, [passageId]: qs }));
        return qs;
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not load linked questions"));
        return [];
      } finally {
        setLoadingLinkedId(null);
      }
    },
    [toast]
  );

  const handleCloseEditor = useCallback(() => {
    if (!saving) setEditorOpen(false);
  }, [saving]);

  const handleCloseQuestionSheet = useCallback(() => {
    if (!savingQuestion) setQTargetPassage(null);
  }, [savingQuestion]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      subjectId: filters.subjectId || "",
      chapterId: filters.chapterId || "",
      difficulty: filters.difficulty || "MEDIUM",
      language: filters.language || "EN",
    });
    setEditorOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      title: p.title || "",
      bodyText: p.content?.text || "",
      subjectId: p.subjectId?._id || p.subjectId || "",
      chapterId: p.chapterId?._id || p.chapterId || "",
      difficulty: p.difficulty || "MEDIUM",
      language: p.language || "EN",
      tagsInput: Array.isArray(p.tags) ? p.tags.join(", ") : "",
      translationGroupId: p.translationGroupId || "",
      assets: Array.isArray(p.content?.assets) ? p.content.assets : [],
    });
    setEditorOpen(true);
  };

  const openAddQuestion = (p) => {
    const existingCount = linkedMap[p._id]?.length ?? p.questionCount ?? 0;
    setQTargetPassage(p);
    setQForm(createEmptyQuestionForm(p, existingCount + 1, isAdmin));
  };

  const updateForm = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const updateQForm = (patch) => setQForm((prev) => ({ ...prev, ...patch }));

  const handleQuestionTypeChange = (nextType) => {
    setQForm((prev) => {
      if (nextType === "TRUE_FALSE") {
        return {
          ...prev,
          type: nextType,
          options: [
            { key: "A", text: "True" },
            { key: "B", text: "False" },
          ],
          correctOptions: [],
        };
      }
      if (nextType === "SINGLE_CORRECT" || nextType === "MULTIPLE_CORRECT") {
        const opts =
          prev.options.length >= 2 && prev.type !== "TRUE_FALSE"
            ? prev.options
            : DEFAULT_MCQ_OPTIONS();
        const validKeys = new Set(opts.map((o) => o.key));
        const kept = (prev.correctOptions || []).filter((k) => validKeys.has(k));
        return {
          ...prev,
          type: nextType,
          options: opts,
          correctOptions:
            nextType === "SINGLE_CORRECT"
              ? kept.length > 0
                ? [kept[0]]
                : []
              : kept,
        };
      }
      return { ...prev, type: nextType };
    });
  };

  const toggleCorrectOption = (key) => {
    setQForm((prev) => {
      if (prev.type === "SINGLE_CORRECT" || prev.type === "TRUE_FALSE") {
        return { ...prev, correctOptions: [key] };
      }
      const exists = prev.correctOptions.includes(key);
      const next = exists
        ? prev.correctOptions.filter((k) => k !== key)
        : [...prev.correctOptions, key];
      return { ...prev, correctOptions: next };
    });
  };

  const updateOptionText = (idx, text) => {
    setQForm((prev) => ({
      ...prev,
      options: prev.options.map((opt, i) => (i === idx ? { ...opt, text } : opt)),
    }));
  };

  const handleCropConfirm = async (croppedFile, dims) => {
    if (!cropJob) return;
    setUploadingAsset(true);
    try {
      const res = await uploadApi.uploadQuestionAsset(croppedFile);
      const uploaded = res?.data?.asset;
      if (!uploaded?.publicId || !(uploaded?.secureUrl || uploaded?.url)) {
        throw new Error("Upload succeeded without asset URL");
      }
      const assetObj = {
        publicId: uploaded.publicId,
        secureUrl: uploaded.secureUrl || uploaded.url,
        role: "QUESTION_IMAGE",
        width: uploaded.width || dims?.width || null,
        height: uploaded.height || dims?.height || null,
        sha256: uploaded.sha256 || null,
        phash: uploaded.phash || null,
        ocrText: uploaded.ocrText || "",
        altText:
          cropJob.target === "question"
            ? "Passage question diagram"
            : form.title.trim()
              ? `${form.title.trim()} diagram`
              : "Passage diagram",
      };
      if (cropJob.target === "question") {
        setQForm((prev) => ({ ...prev, assets: [...prev.assets, assetObj] }));
      } else {
        setForm((prev) => ({ ...prev, assets: [...prev.assets, assetObj] }));
      }
      setCropJob(null);
      toast.success("Diagram uploaded.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload diagram image"));
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleRemoveAsset = (publicId, target = "passage") => {
    if (target === "question") {
      setQForm((prev) => ({
        ...prev,
        assets: prev.assets.filter((a) => a.publicId !== publicId),
      }));
      uploadApi.deleteAsset(publicId).catch(() => {});
      return;
    }
    setForm((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.publicId !== publicId),
    }));
    const existedBefore = editing?.content?.assets?.some((a) => a.publicId === publicId);
    if (!existedBefore) {
      uploadApi.deleteAsset(publicId).catch(() => {});
    }
  };

  const handleSave = async (e, { openQuestionAfter = false } = {}) => {
    if (e?.preventDefault) e.preventDefault();
    const trimmedText = form.bodyText.trim();
    if (!trimmedText && form.assets.length === 0) {
      toast.error("Please add passage text or at least one diagram image.");
      return;
    }

    const tags = form.tagsInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      title: form.title.trim(),
      difficulty: form.difficulty,
      language: form.language,
      subjectId: form.subjectId || null,
      chapterId: form.subjectId && form.chapterId ? form.chapterId : null,
      translationGroupId: form.translationGroupId.trim() || null,
      tags,
      content: {
        text: trimmedText,
        assets: form.assets.map((a, idx) => ({
          publicId: a.publicId,
          secureUrl: a.secureUrl || a.url,
          role: a.role || "QUESTION_IMAGE",
          order: idx,
          width: a.width ?? null,
          height: a.height ?? null,
          sha256: a.sha256 || null,
          phash: a.phash || null,
          ocrText: a.ocrText || "",
          altText: a.altText || "",
        })),
      },
    };

    setSaving(true);
    try {
      let savedPassage = editing;
      if (editing) {
        const res = await passageApi.update(editing._id, payload);
        savedPassage = res?.data?.passage || editing;
        toast.success("Passage updated.");
      } else {
        const res = await passageApi.create(payload);
        savedPassage = res?.data?.passage || null;
        toast.success("Passage created.");
      }
      setEditorOpen(false);
      loadPassages();
      if (openQuestionAfter && savedPassage?._id) {
        openAddQuestion(savedPassage);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save passage"));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePassageQuestion = async (e, { addAnother = false } = {}) => {
    if (e?.preventDefault) e.preventDefault();
    if (!qTargetPassage) return;

    if (!qForm.subjectId || !qForm.chapterId) {
      toast.error("Please select a Subject and Chapter for this question.");
      return;
    }
    if (!qForm.text.trim() && qForm.assets.length === 0) {
      toast.error("Please enter the question statement or attach a diagram.");
      return;
    }

    const isOptionType =
      qForm.type === "SINGLE_CORRECT" ||
      qForm.type === "MULTIPLE_CORRECT" ||
      qForm.type === "TRUE_FALSE";
    const isNumericType = qForm.type === "INTEGER" || qForm.type === "NUMERICAL";

    let options = [];
    const answer = {
      correctOptions: [],
      numericValue: null,
      numericRange: { min: null, max: null },
      tolerance: null,
      unit: null,
      textAnswer: null,
    };
    let scoringStrategy = "EXACT_MATCH";

    if (isOptionType) {
      options = qForm.options
        .map((o) => ({
          key: o.key,
          content: { text: o.text.trim(), assets: [] },
        }))
        .filter((o) => o.content.text.length > 0);

      if (options.length < 2) {
        toast.error("Please provide at least 2 options.");
        return;
      }
      const validKeys = new Set(options.map((o) => o.key));
      const selectedCorrect = qForm.correctOptions.filter((k) => validKeys.has(k));
      if (selectedCorrect.length === 0) {
        toast.error("Please tap at least one option letter to mark the correct answer.");
        return;
      }
      answer.correctOptions = selectedCorrect;
    } else if (isNumericType) {
      const parsedNum = Number(qForm.numericValue);
      if (qForm.numericValue === "" || Number.isNaN(parsedNum)) {
        toast.error("Please enter a valid numeric answer.");
        return;
      }
      answer.numericValue = parsedNum;
      if (qForm.tolerance !== "" && !Number.isNaN(Number(qForm.tolerance))) {
        answer.tolerance = Number(qForm.tolerance);
      }
      if (qForm.unit.trim()) {
        answer.unit = qForm.unit.trim();
      }
      scoringStrategy = "NUMERICAL_TOLERANCE";
    } else {
      if (!qForm.textAnswer.trim()) {
        toast.error("Please enter the model text answer.");
        return;
      }
      answer.textAnswer = qForm.textAnswer.trim();
      scoringStrategy = "MANUAL";
    }

    const payload = {
      domain: "ACADEMIC",
      type: qForm.type,
      difficulty: qForm.difficulty,
      language: qForm.language,
      passageId: qTargetPassage._id,
      passageOrder: Math.max(1, Number(qForm.passageOrder) || 1),
      subjectId: qForm.subjectId,
      chapterId: qForm.chapterId,
      content: {
        text: qForm.text.trim(),
        assets: qForm.assets.map((a, idx) => ({
          publicId: a.publicId,
          secureUrl: a.secureUrl || a.url,
          role: "QUESTION_IMAGE",
          order: idx,
          width: a.width ?? null,
          height: a.height ?? null,
          sha256: a.sha256 || null,
          phash: a.phash || null,
          ocrText: a.ocrText || "",
          altText: a.altText || "",
        })),
      },
      options,
      answer,
      marks: {
        positive: Number(qForm.positiveMarks) || 4,
        negative: Number(qForm.negativeMarks) || 0,
        partial: 0,
        strategy: scoringStrategy,
      },
      solution: {
        hint: qForm.hint.trim(),
        content: { text: qForm.solutionText.trim(), assets: [] },
      },
      source: qForm.isPyq
        ? {
            isPyq: true,
            examCode: qForm.pyqExamCode || null,
            year: qForm.pyqYear ? Number(qForm.pyqYear) : null,
            shift: qForm.pyqShift.trim() || null,
            reference: "",
          }
        : { isPyq: false },
      status: isAdmin ? qForm.status : "PENDING_REVIEW",
    };

    setSavingQuestion(true);
    try {
      await questionApi.create(payload);
      const passageId = qTargetPassage._id;
      setExpandedId(passageId);
      if (addAnother) {
        toast.success("Question added! Ready for the next question.");
        const nextOrder = (Number(qForm.passageOrder) || 1) + 1;
        setQForm((prev) => ({
          ...createEmptyQuestionForm(qTargetPassage, nextOrder, isAdmin),
          subjectId: prev.subjectId,
          chapterId: prev.chapterId,
          type: prev.type,
          difficulty: prev.difficulty,
          language: prev.language,
          positiveMarks: prev.positiveMarks,
          negativeMarks: prev.negativeMarks,
          isPyq: prev.isPyq,
          pyqExamCode: prev.pyqExamCode,
          pyqYear: prev.pyqYear,
          pyqShift: prev.pyqShift,
          status: prev.status,
        }));
      } else {
        toast.success("Question added to passage!");
        setQTargetPassage(null);
      }
      await Promise.all([loadPassages(), fetchLinkedQuestions(passageId)]);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not add question to passage"));
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleToggleLinked = async (passageId) => {
    if (expandedId === passageId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(passageId);
    if (linkedMap[passageId]) return;
    await fetchLinkedQuestions(passageId);
  };

  const toggleRevealLinkedAnswer = (qId) => {
    setRevealedLinkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await passageApi.remove(deleteTarget._id);
      toast.success("Passage deleted.");
      setDeleteTarget(null);
      loadPassages();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete passage"));
    } finally {
      setDeleting(false);
    }
  };

  const canEditPassage = (p) => {
    if (isAdmin) return true;
    const ownerId = p.createdBy?._id || p.createdBy;
    const myId = user?._id || user?.id;
    return Boolean(ownerId && myId && String(ownerId) === String(myId));
  };

  const isOptionType =
    qForm.type === "SINGLE_CORRECT" ||
    qForm.type === "MULTIPLE_CORRECT" ||
    qForm.type === "TRUE_FALSE";
  const isNumericType = qForm.type === "INTEGER" || qForm.type === "NUMERICAL";

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">Passages</h1>
            <Badge tone="neutral">{totalPassages} Total</Badge>
          </div>
          <p className="mt-1 text-sm text-fg-muted">
            Create comprehension passages and attach linked questions with options, answers, and solutions.
          </p>
        </div>

        <Button
          size="sm"
          variant="primary"
          leftIcon={<PlusIcon className="h-4 w-4" />}
          onClick={openCreate}
        >
          New Passage
        </Button>
      </div>

      {/* Smart Filter Bar */}
      <Card className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
            <Input
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              placeholder="Search passage title, text, or tags..."
              className="pl-10"
            />
          </div>
          <PopupSelect
            value={filters.subjectId}
            onChange={(val) => setFilters((f) => ({ ...f, subjectId: val, chapterId: "" }))}
            options={subjectFilterOptions}
            placeholder="All Subjects"
            searchable
          />
          <PopupSelect
            value={filters.chapterId}
            onChange={(val) => setFilters((f) => ({ ...f, chapterId: val }))}
            options={chapterFilterOptions}
            placeholder="All Chapters"
            disabled={!filters.subjectId}
            searchable
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-44">
            <PopupSelect
              value={filters.difficulty}
              onChange={(val) => setFilters((f) => ({ ...f, difficulty: val }))}
              options={DIFFICULTY_OPTIONS}
              placeholder="Difficulty"
            />
          </div>
          <div className="w-full sm:w-44">
            <PopupSelect
              value={filters.language}
              onChange={(val) => setFilters((f) => ({ ...f, language: val }))}
              options={LANGUAGE_OPTIONS}
              placeholder="Language"
            />
          </div>
          {hasActiveFilters && (
            <Button
              size="xs"
              variant="secondary"
              onClick={() => setFilters(EMPTY_FILTERS)}
            >
              Clear Filters
            </Button>
          )}
        </div>
      </Card>

      {error && (
        <ErrorState title="Could not load passages" description={error} onRetry={loadPassages} />
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <Card key={n} className="space-y-2">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-12 w-full" />
            </Card>
          ))}
        </div>
      ) : passages.length === 0 ? (
        <Card>
          <EmptyState
            icon={<BookOpenIcon className="h-7 w-7" />}
            title={hasActiveFilters ? "No matching passages" : "No passages yet"}
            description={
              hasActiveFilters
                ? "Try clearing or adjusting your search and filter criteria."
                : "Add a comprehension passage to link multiple JEE Advanced or Board questions to it."
            }
            action={
              hasActiveFilters ? (
                <Button size="sm" variant="secondary" onClick={() => setFilters(EMPTY_FILTERS)}>
                  Reset Filters
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={openCreate}>
                  Create First Passage
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {passages.map((p) => {
            const count = p.questionCount ?? p.linkedQuestionCount ?? 0;
            const isExpanded = expandedId === p._id;
            const linkedQuestions = linkedMap[p._id] || [];

            return (
              <Card key={p._id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1.5">
                    <h2 className="text-base font-bold text-fg">
                      {p.title || "Untitled Passage"}
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={DIFFICULTY_TONE[p.difficulty] || "neutral"}>
                        {p.difficulty || "MEDIUM"}
                      </Badge>
                      <Badge tone="neutral">{p.language || "EN"}</Badge>
                      <Badge tone={count > 0 ? "primary" : "neutral"}>
                        {count} approved question{count === 1 ? "" : "s"}
                      </Badge>
                      {p.subjectId?.name && (
                        <Badge tone="neutral">{p.subjectId.name}</Badge>
                      )}
                      {p.chapterId?.title && (
                        <Badge tone="neutral">{p.chapterId.title}</Badge>
                      )}
                      {p.content?.assets?.length > 0 && (
                        <Badge tone="neutral">
                          {p.content.assets.length} diagram{p.content.assets.length > 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="primary"
                      leftIcon={<PlusIcon className="h-3.5 w-3.5" />}
                      onClick={() => openAddQuestion(p)}
                    >
                      Add Question
                    </Button>
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => handleToggleLinked(p._id)}
                    >
                      <span className="inline-flex items-center gap-1">
                        <span>{isExpanded ? "Hide Questions" : "Linked Questions"}</span>
                        <ChevronDownIcon
                          className={`h-3.5 w-3.5 transition-transform ${
                            isExpanded ? "rotate-180" : ""
                          }`}
                        />
                      </span>
                    </Button>
                    {canEditPassage(p) && (
                      <Button size="xs" variant="secondary" onClick={() => openEdit(p)}>
                        Edit
                      </Button>
                    )}
                    {isAdmin && (
                      <Button
                        size="xs"
                        variant="danger"
                        leftIcon={<TrashIcon className="h-3.5 w-3.5" />}
                        onClick={() => setDeleteTarget(p)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>

                {p.content?.text && (
                  <div className="line-clamp-3 text-sm leading-relaxed text-fg-muted">
                    <MathText text={p.content.text} />
                  </div>
                )}

                {p.content?.assets?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {p.content.assets.map((asset, idx) => (
                      <DiagramImage
                        key={asset.publicId || idx}
                        src={asset.secureUrl || asset.url}
                        alt={asset.altText || "Passage diagram"}
                        variant="option"
                      />
                    ))}
                  </div>
                )}

                {Array.isArray(p.tags) && p.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {p.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-fg-muted"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {isExpanded && (
                  <div className="rounded-2xl border border-line bg-surface-2/60 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-fg-muted">
                        Linked Questions ({linkedQuestions.length})
                      </p>
                      <Button
                        size="xs"
                        variant="primary"
                        leftIcon={<PlusIcon className="h-3.5 w-3.5" />}
                        onClick={() => openAddQuestion(p)}
                      >
                        Add Question
                      </Button>
                    </div>

                    {loadingLinkedId === p._id ? (
                      <Skeleton className="h-10 w-full" />
                    ) : linkedQuestions.length === 0 ? (
                      <p className="text-xs text-fg-muted">
                        No questions are linked to this passage yet. Tap &ldquo;Add Question&rdquo; to attach one with options and answer.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {linkedQuestions.map((q, idx) => {
                          const revealed = revealedLinkedIds.has(q._id);
                          const correctKeys = q.answer?.correctOptions || [];
                          const hasAns =
                            correctKeys.length > 0 ||
                            q.answer?.numericValue != null ||
                            Boolean(q.answer?.textAnswer) ||
                            Boolean(q.solution?.content?.text) ||
                            Boolean(q.solution?.hint);

                          return (
                            <div
                              key={q._id}
                              className="rounded-xl border border-line bg-surface p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                                    <span className="text-primary">
                                      Q{q.passageOrder || idx + 1}
                                    </span>
                                    <Badge tone="neutral">{q.type}</Badge>
                                    <Badge tone="neutral">{q.status}</Badge>
                                    {isPyqSource(q.source) && (
                                      <span className="rounded-full border border-purple-300/60 bg-purple-500/15 px-2 py-0.5 text-[11px] font-bold text-purple-700 dark:text-purple-200">
                                        {formatPyqBadgeText(q.source)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs leading-relaxed text-fg">
                                    <MathText text={q.content?.text || ""} />
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {hasAns && (
                                    <Button
                                      size="xs"
                                      variant="secondary"
                                      leftIcon={
                                        revealed ? (
                                          <EyeOffIcon className="h-3.5 w-3.5" />
                                        ) : (
                                          <EyeIcon className="h-3.5 w-3.5" />
                                        )
                                      }
                                      onClick={() => toggleRevealLinkedAnswer(q._id)}
                                    >
                                      {revealed ? "Hide Answer" : "Show Answer"}
                                    </Button>
                                  )}
                                  <Button
                                    size="xs"
                                    variant="secondary"
                                    leftIcon={<EditIcon className="h-3.5 w-3.5" />}
                                    onClick={() => navigate(`/admin?edit=${q._id}`)}
                                  >
                                    Edit
                                  </Button>
                                </div>
                              </div>

                              {q.options?.length > 0 && (
                                <div className="grid gap-1.5 sm:grid-cols-2">
                                  {q.options.map((opt) => {
                                    const isCorr = revealed && correctKeys.includes(opt.key);
                                    return (
                                      <div
                                        key={opt.key}
                                        className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                                          isCorr
                                            ? "border-emerald-300 bg-emerald-50/70 text-emerald-950 font-semibold"
                                            : "border-line bg-surface-2/60 text-fg-muted"
                                        }`}
                                      >
                                        <span className="min-w-0">
                                          <strong className="mr-1">{opt.key}.</strong>
                                          <MathText text={opt.content?.text || ""} />
                                        </span>
                                        {isCorr && (
                                          <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {revealed && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 text-xs space-y-1">
                                  {correctKeys.length > 0 && (
                                    <p className="font-bold text-emerald-800">
                                      Correct Answer: {correctKeys.join(", ")}
                                    </p>
                                  )}
                                  {q.answer?.numericValue != null && (
                                    <p className="font-bold text-emerald-800">
                                      Answer: {q.answer.numericValue}
                                      {q.answer.tolerance ? ` (±${q.answer.tolerance})` : ""}
                                      {q.answer.unit ? ` ${q.answer.unit}` : ""}
                                    </p>
                                  )}
                                  {q.answer?.textAnswer && (
                                    <div className="text-fg">
                                      <strong>Answer: </strong>
                                      <MathText text={q.answer.textAnswer} />
                                    </div>
                                  )}
                                  {q.solution?.content?.text && (
                                    <div className="text-fg-muted">
                                      <strong>Solution: </strong>
                                      <MathText text={q.solution.content.text} />
                                    </div>
                                  )}
                                  {q.solution?.hint && (
                                    <div className="text-fg-muted">
                                      <strong>Hint: </strong>
                                      <MathText text={q.solution.hint} />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Passage Create / Edit Sheet */}
      <Sheet
        open={editorOpen}
        onClose={handleCloseEditor}
        title={editing ? "Edit Passage" : "New Passage"}
        subtitle="Supports LaTeX ($...$), subject/chapter mapping, and diagram uploads"
        maxWidth="sm:max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Passage Title" htmlFor="passage-title">
            <Input
              id="passage-title"
              required
              value={form.title}
              onChange={(e) => updateForm({ title: e.target.value })}
              placeholder="e.g. Paragraph on Electromagnetic Induction"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <PopupSelect
              label="Subject (Optional)"
              value={form.subjectId}
              onChange={(val) => updateForm({ subjectId: val, chapterId: "" })}
              options={formSubjectOptions}
              placeholder="No Subject (General)"
              searchable
            />
            <PopupSelect
              label="Chapter (Optional)"
              value={form.chapterId}
              onChange={(val) => updateForm({ chapterId: val })}
              options={formChapterOptions}
              placeholder="No Specific Chapter"
              disabled={!form.subjectId}
              searchable
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <PopupSelect
              label="Difficulty"
              value={form.difficulty}
              onChange={(val) => updateForm({ difficulty: val })}
              options={FORM_DIFFICULTY_OPTIONS}
            />
            <PopupSelect
              label="Language"
              value={form.language}
              onChange={(val) => updateForm({ language: val })}
              options={FORM_LANGUAGE_OPTIONS}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="passage-body"
                className="text-xs font-bold text-fg-muted"
              >
                Passage Content (supports LaTeX $...$)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-3 active:scale-95">
                <ImageIcon className="h-3.5 w-3.5 text-primary" />
                <span>{uploadingAsset ? "Uploading..." : "Add Diagram"}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingAsset || form.assets.length >= 10}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) setCropJob({ file: f, target: "passage" });
                  }}
                />
              </label>
            </div>
            <Textarea
              id="passage-body"
              rows={6}
              value={form.bodyText}
              onChange={(e) => updateForm({ bodyText: e.target.value })}
              placeholder="Write the comprehension paragraph... Use $...$ for inline math or $$...$$ for equations."
            />
            {form.bodyText.trim() && (
              <div className="mt-2 rounded-2xl border border-line bg-surface-2/70 p-3 text-sm leading-relaxed text-fg">
                <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-fg-muted">
                  Live Preview
                </p>
                <MathText text={form.bodyText} />
              </div>
            )}
          </div>

          {form.assets.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-fg-muted">
                Attached Diagrams ({form.assets.length}/10)
              </p>
              <div className="flex flex-wrap gap-2.5">
                {form.assets.map((a) => (
                  <div key={a.publicId} className="relative">
                    <img
                      src={a.secureUrl || a.url}
                      alt={a.altText || "Passage diagram"}
                      className="h-20 rounded-xl border border-line bg-white object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveAsset(a.publicId, "passage")}
                      aria-label="Remove passage diagram"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-danger text-white shadow-sm"
                    >
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tags (Comma-separated)" htmlFor="passage-tags">
              <Input
                id="passage-tags"
                value={form.tagsInput}
                onChange={(e) => updateForm({ tagsInput: e.target.value })}
                placeholder="e.g. electrodynamics, jee-adv, paragraph"
              />
            </Field>
            <Field label="Translation Group ID (Optional)" htmlFor="passage-tgroup">
              <Input
                id="passage-tgroup"
                value={form.translationGroupId}
                onChange={(e) => updateForm({ translationGroupId: e.target.value })}
                placeholder="Link EN & BN versions"
              />
            </Field>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={handleCloseEditor} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="secondary" loading={saving}>
              {editing ? "Save Only" : "Create Only"}
            </Button>
            <Button
              type="button"
              variant="primary"
              leftIcon={<PlusIcon className="h-3.5 w-3.5" />}
              loading={saving}
              onClick={(e) => handleSave(e, { openQuestionAfter: true })}
            >
              {editing ? "Save & Add Question" : "Create & Add Question"}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Add Question to Passage Sheet */}
      <Sheet
        open={Boolean(qTargetPassage)}
        onClose={handleCloseQuestionSheet}
        title="Add Question to Passage"
        subtitle={qTargetPassage?.title || "Untitled Passage"}
        maxWidth="sm:max-w-2xl"
      >
        <form onSubmit={handleSavePassageQuestion} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <PopupSelect
                label="Question Type"
                value={qForm.type}
                onChange={handleQuestionTypeChange}
                options={QUESTION_TYPE_OPTIONS}
              />
            </div>
            <Field label="Order in Passage" htmlFor="pq-order">
              <Input
                id="pq-order"
                type="number"
                min={1}
                value={qForm.passageOrder}
                onChange={(e) => updateQForm({ passageOrder: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <PopupSelect
              label="Subject *"
              value={qForm.subjectId}
              onChange={(val) => updateQForm({ subjectId: val, chapterId: "" })}
              options={qSubjectOptions}
              placeholder="Select Subject"
              searchable
            />
            <PopupSelect
              label="Chapter *"
              value={qForm.chapterId}
              onChange={(val) => updateQForm({ chapterId: val })}
              options={qChapterOptions}
              placeholder="Select Chapter"
              disabled={!qForm.subjectId}
              searchable
            />
          </div>

          {/* Question Statement */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="pq-text" className="text-xs font-bold text-fg-muted">
                Question Statement (supports LaTeX $...$)
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 text-xs font-bold text-fg hover:bg-surface-3 active:scale-95">
                <ImageIcon className="h-3.5 w-3.5 text-primary" />
                <span>{uploadingAsset ? "Uploading..." : "Add Diagram"}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingAsset || qForm.assets.length >= 10}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) setCropJob({ file: f, target: "question" });
                  }}
                />
              </label>
            </div>
            <Textarea
              id="pq-text"
              rows={3}
              value={qForm.text}
              onChange={(e) => updateQForm({ text: e.target.value })}
              placeholder="Write the question based on the passage..."
            />
            {qForm.text.trim() && (
              <div className="mt-2 rounded-xl border border-line bg-surface-2/70 p-2.5 text-xs text-fg">
                <MathText text={qForm.text} />
              </div>
            )}
            {qForm.assets.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {qForm.assets.map((a) => (
                  <div key={a.publicId} className="relative">
                    <img
                      src={a.secureUrl || a.url}
                      alt={a.altText || "Question diagram"}
                      className="h-16 rounded-xl border border-line bg-white object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveAsset(a.publicId, "question")}
                      aria-label="Remove question diagram"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-danger text-white shadow-sm"
                    >
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Options & Correct Answer Builder */}
          {isOptionType && (
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-fg-muted">
                Options &amp; Correct Answer (tap A/B/C/D to mark correct)
              </p>
              {qForm.options.map((opt, idx) => {
                const isCorrect = qForm.correctOptions.includes(opt.key);
                return (
                  <div key={opt.key} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCorrectOption(opt.key)}
                      aria-pressed={isCorrect}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xs font-extrabold transition-all active:scale-95 ${
                        isCorrect
                          ? "border-emerald-500 bg-emerald-600 text-white shadow-xs"
                          : "border-line bg-surface-2 text-fg-muted hover:border-primary"
                      }`}
                    >
                      {isCorrect ? <CheckCircleIcon className="h-4 w-4" /> : opt.key}
                    </button>
                    <Input
                      value={opt.text}
                      onChange={(e) => updateOptionText(idx, e.target.value)}
                      placeholder={`Option ${opt.key} (supports $LaTeX$)`}
                      readOnly={qForm.type === "TRUE_FALSE"}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {isNumericType && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Correct Number *" htmlFor="pq-num">
                <Input
                  id="pq-num"
                  type="number"
                  step="any"
                  required
                  value={qForm.numericValue}
                  onChange={(e) => updateQForm({ numericValue: e.target.value })}
                  placeholder="e.g. 42"
                />
              </Field>
              <Field label="Tolerance (±)" htmlFor="pq-tol">
                <Input
                  id="pq-tol"
                  type="number"
                  step="any"
                  min={0}
                  value={qForm.tolerance}
                  onChange={(e) => updateQForm({ tolerance: e.target.value })}
                  placeholder="e.g. 0.05"
                />
              </Field>
              <Field label="Unit (Optional)" htmlFor="pq-unit">
                <Input
                  id="pq-unit"
                  value={qForm.unit}
                  onChange={(e) => updateQForm({ unit: e.target.value })}
                  placeholder="e.g. m/s"
                />
              </Field>
            </div>
          )}

          {!isOptionType && !isNumericType && (
            <Field label="Model Answer *" htmlFor="pq-text-ans">
              <Textarea
                id="pq-text-ans"
                rows={3}
                required
                value={qForm.textAnswer}
                onChange={(e) => updateQForm({ textAnswer: e.target.value })}
                placeholder="Write the expected model answer..."
              />
            </Field>
          )}

          {/* Marks & Difficulty */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="+ Marks" htmlFor="pq-pos">
              <Input
                id="pq-pos"
                type="number"
                min={0}
                step="0.5"
                value={qForm.positiveMarks}
                onChange={(e) => updateQForm({ positiveMarks: e.target.value })}
              />
            </Field>
            <Field label="- Negative" htmlFor="pq-neg">
              <Input
                id="pq-neg"
                type="number"
                min={0}
                step="0.25"
                value={qForm.negativeMarks}
                onChange={(e) => updateQForm({ negativeMarks: e.target.value })}
              />
            </Field>
            <PopupSelect
              label="Difficulty"
              value={qForm.difficulty}
              onChange={(val) => updateQForm({ difficulty: val })}
              options={FORM_DIFFICULTY_OPTIONS}
            />
            <PopupSelect
              label="Language"
              value={qForm.language}
              onChange={(val) => updateQForm({ language: val })}
              options={FORM_LANGUAGE_OPTIONS}
            />
          </div>

          {/* Optional PYQ Tag */}
          <div className="space-y-2.5 rounded-2xl border border-purple-200/70 bg-purple-50/40 p-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-purple-900">
              <input
                type="checkbox"
                checked={qForm.isPyq}
                onChange={(e) => updateQForm({ isPyq: e.target.checked })}
                className="h-4 w-4 rounded accent-purple-600"
              />
              <span>Mark as Previous Year Question (PYQ)</span>
            </label>
            {qForm.isPyq && (
              <div className="grid gap-2.5 sm:grid-cols-3">
                <PopupSelect
                  label="PYQ Exam"
                  value={qForm.pyqExamCode}
                  onChange={(val) => updateQForm({ pyqExamCode: val })}
                  options={PYQ_FORM_EXAM_OPTIONS}
                />
                <Field label="Year" htmlFor="pq-pyq-year">
                  <Input
                    id="pq-pyq-year"
                    type="number"
                    min={1980}
                    max={2035}
                    value={qForm.pyqYear}
                    onChange={(e) => updateQForm({ pyqYear: e.target.value })}
                  />
                </Field>
                <Field label="Shift / Paper" htmlFor="pq-pyq-shift">
                  <Input
                    id="pq-pyq-shift"
                    value={qForm.pyqShift}
                    onChange={(e) => updateQForm({ pyqShift: e.target.value })}
                    placeholder="e.g. Paper 1"
                  />
                </Field>
              </div>
            )}
          </div>

          {/* Solution & Hint */}
          <Field label="Step-by-step Solution (Optional)" htmlFor="pq-sol">
            <Textarea
              id="pq-sol"
              rows={2}
              value={qForm.solutionText}
              onChange={(e) => updateQForm({ solutionText: e.target.value })}
              placeholder="Explain how to arrive at the answer..."
            />
          </Field>

          <Field label="Hint (Optional)" htmlFor="pq-hint">
            <Input
              id="pq-hint"
              value={qForm.hint}
              onChange={(e) => updateQForm({ hint: e.target.value })}
              placeholder="Short hint for students"
            />
          </Field>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={handleCloseQuestionSheet}
              disabled={savingQuestion}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="secondary"
              leftIcon={<PlusIcon className="h-3.5 w-3.5" />}
              loading={savingQuestion}
              onClick={(e) => handleSavePassageQuestion(e, { addAnother: true })}
            >
              Save &amp; Add Another
            </Button>
            <Button type="submit" variant="primary" loading={savingQuestion}>
              Save Question
            </Button>
          </div>
        </form>
      </Sheet>

      {cropJob && (
        <ImageCropModal
          file={cropJob.file}
          title={
            cropJob.target === "question"
              ? "Crop Passage Question Diagram"
              : "Crop Passage Diagram"
          }
          onCancel={() => setCropJob(null)}
          onConfirm={handleCropConfirm}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        tone="danger"
        title={`Delete passage "${deleteTarget?.title || ""}"?`}
        description="This permanently removes the passage. Make sure no active questions rely on it."
        confirmLabel="Delete Passage"
      />
    </div>
  );
}
