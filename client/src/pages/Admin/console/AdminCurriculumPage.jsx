import { useCallback, useEffect, useMemo, useState } from "react";
import { curriculumApi } from "../../../services/curriculum.api.js";
import { questionApi } from "../../../services/question.api.js";
import { catalogueApi } from "../../../services/catalogue.api.js";
import { useToast } from "../../../context/ToastContext.jsx";
import { getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Tabs,
  Field,
  Input,
  PopupSelect,
  ConfirmDialog,
  EmptyState,
  Skeleton,
} from "../../../components/ui/index.js";
import {
  PlusIcon,
  CheckCircleIcon,
  LayersIcon,
  BookOpenIcon,
  TrashIcon,
  AlertTriangleIcon,
} from "../../../components/ui/Icons.jsx";

const STATUS_TONE = {
  DRAFT: "neutral",
  UNDER_REVIEW: "warning",
  PUBLISHED: "success",
  SUPERSEDED: "info",
  ARCHIVED: "danger",
  ACTIVE: "success",
};

const BOARD_TYPE_OPTIONS = [
  { value: "STATE", label: "State Board" },
  { value: "NATIONAL", label: "National Board" },
  { value: "INTERNATIONAL", label: "International Board" },
  { value: "OTHER", label: "Other" },
];

const SUBJECT_CATEGORY_OPTIONS = [
  { value: "COMPULSORY", label: "Compulsory" },
  { value: "ELECTIVE", label: "Elective" },
  { value: "LANGUAGE", label: "Language" },
  { value: "OPTIONAL", label: "Optional" },
  { value: "ADDITIONAL", label: "Additional" },
];

const EXAM_ROLE_OPTIONS = [
  { value: "SYLLABUS_ELIGIBLE", label: "Syllabus Eligible" },
  { value: "PAST_PAPER", label: "Past Paper (PYQ)" },
  { value: "PRACTICE_POOL", label: "Practice Pool" },
  { value: "COMPETITIVE_TAG", label: "Competitive Tag" },
];

export default function AdminCurriculumPage() {
  const toast = useToast();
  const [tab, setTab] = useState("versions");
  const [loading, setLoading] = useState(true);

  const [boards, setBoards] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [versions, setVersions] = useState([]);
  const [exams, setExams] = useState([]);

  // Selected version detail & subjects/chapters
  const [selectedVersionId, setSelectedVersionId] = useState("");
  const [versionDetail, setVersionDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Version Diff state
  const [compareBaseId, setCompareBaseId] = useState("");
  const [compareTargetId, setCompareTargetId] = useState("");
  const [diffResult, setDiffResult] = useState(null);
  const [comparing, setComparing] = useState(false);

  // Confirmation modal for high-impact transitions
  const [confirmState, setConfirmState] = useState(null);
  const [busy, setBusy] = useState(false);

  // Forms: Board, Class, Session
  const [boardForm, setBoardForm] = useState({
    name: "",
    shortName: "",
    code: "",
    state: "",
    boardType: "STATE",
  });
  const [sessionForm, setSessionForm] = useState({
    name: "2027-28",
    code: "2027_28",
    startDate: "2027-04-01",
    endDate: "2028-03-31",
    status: "UPCOMING",
  });

  // Forms: New Draft Version
  const [versionForm, setVersionForm] = useState({
    boardId: "",
    classId: "",
    academicSessionId: "",
    versionLabel: "",
    cloneFromVersionId: "",
    changeSummary: "",
  });

  // Forms: New Subject & Chapter inside selected Draft Version
  const [subjectForm, setSubjectForm] = useState({
    name: "",
    code: "",
    category: "COMPULSORY",
  });
  const [chapterForm, setChapterForm] = useState({
    curriculumSubjectId: "",
    title: "",
    chapterNumber: "",
    term: "",
    topicsText: "",
  });

  // Central Question Bank Mapper state
  const [qSearch, setQSearch] = useState("");
  const [questions, setQuestions] = useState([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [questionMappings, setQuestionMappings] = useState([]);
  const [examMappings, setExamMappings] = useState([]);
  const [mapVersionId, setMapVersionId] = useState("");
  const [mapSubjects, setMapSubjects] = useState([]);
  const [mapSubjectId, setMapSubjectId] = useState("");
  const [mapChapters, setMapChapters] = useState([]);
  const [mapChapterId, setMapChapterId] = useState("");
  const [mapExamId, setMapExamId] = useState("");
  const [mapExamRole, setMapExamRole] = useState("COMPETITIVE_TAG");
  const [mapExamYear, setMapExamYear] = useState("");
  const [bulkSelectedQIds, setBulkSelectedQIds] = useState([]);
  const [bulkResult, setBulkResult] = useState(null);
  const [sourceForm, setSourceForm] = useState({
    title: "",
    url: "",
    issuingAuthority: "",
    sourceType: "SYLLABUS",
    publishedDate: "",
    effectiveDate: "",
    verificationStatus: "UNVERIFIED",
    notes: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, cRes, sRes, vRes, eRes] = await Promise.all([
        curriculumApi.listBoards({ limit: 100 }),
        curriculumApi.listClasses(),
        curriculumApi.listSessions(),
        curriculumApi.listVersions({ limit: 100 }),
        catalogueApi.listExams({ limit: 100 }),
      ]);
      const bList = bRes?.data?.boards || [];
      const cList = cRes?.data?.classes || [];
      const sList = sRes?.data?.sessions || [];
      const vList = vRes?.data?.versions || [];
      const eList = eRes?.data?.exams || [];

      setBoards(bList);
      setClasses(cList);
      setSessions(sList);
      setVersions(vList);
      setExams(eList);

      if (!selectedVersionId && vList.length > 0) {
        setSelectedVersionId(vList[0]._id);
      }
      if (!mapVersionId && vList.length > 0) {
        setMapVersionId(vList[0]._id);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load curriculum configuration"));
    } finally {
      setLoading(false);
    }
  }, [selectedVersionId, mapVersionId, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadVersionDetail = useCallback(
    async (vid) => {
      if (!vid) {
        setVersionDetail(null);
        return;
      }
      setLoadingDetail(true);
      try {
        const res = await curriculumApi.getVersionDetail(vid);
        setVersionDetail(res?.data || null);
      } catch (err) {
        toast.error(getErrorMessage(err, "Could not load curriculum version details"));
      } finally {
        setLoadingDetail(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadVersionDetail(selectedVersionId);
  }, [selectedVersionId, loadVersionDetail]);

  // Load subjects/chapters for Question Mapper
  useEffect(() => {
    if (!mapVersionId) {
      setMapSubjects([]);
      setMapChapters([]);
      return;
    }
    curriculumApi
      .listVersionSubjects(mapVersionId)
      .then((res) => {
        const subs = res?.data?.subjects || [];
        setMapSubjects(subs);
        setMapSubjectId((prev) =>
          subs.some((s) => s._id === prev) ? prev : subs[0]?._id || ""
        );
      })
      .catch(() => setMapSubjects([]));
  }, [mapVersionId]);

  useEffect(() => {
    if (!mapVersionId || !mapSubjectId) {
      setMapChapters([]);
      return;
    }
    curriculumApi
      .listVersionChapters(mapVersionId, { curriculumSubjectId: mapSubjectId })
      .then((res) => {
        const chs = res?.data?.chapters || [];
        setMapChapters(chs);
        setMapChapterId(chs[0]?._id || "");
      })
      .catch(() => setMapChapters([]));
  }, [mapVersionId, mapSubjectId]);

  const loadQuestionsForMapper = useCallback(async () => {
    try {
      const res = await questionApi.list({
        domain: "ACADEMIC",
        search: qSearch.trim() || undefined,
        limit: 25,
      });
      setQuestions(res?.data?.questions || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not search central question bank"));
    }
  }, [qSearch, toast]);

  useEffect(() => {
    if (tab === "mapper") {
      loadQuestionsForMapper();
    }
  }, [tab, loadQuestionsForMapper]);

  const loadSelectedQuestionMappings = useCallback(async (qid) => {
    if (!qid) {
      setQuestionMappings([]);
      setExamMappings([]);
      return;
    }
    try {
      const [cRes, eRes] = await Promise.all([
        curriculumApi.listQuestionMappings({ questionId: qid, limit: 100 }),
        curriculumApi.listExamMappings({ questionId: qid, limit: 100 }),
      ]);
      setQuestionMappings(cRes?.data?.mappings || []);
      setExamMappings(eRes?.data?.mappings || []);
    } catch {
      setQuestionMappings([]);
      setExamMappings([]);
    }
  }, []);

  useEffect(() => {
    loadSelectedQuestionMappings(selectedQuestionId);
  }, [selectedQuestionId, loadSelectedQuestionMappings]);

  const handleCreateBoard = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await curriculumApi.createBoard({
        ...boardForm,
        state: boardForm.state.trim() || null,
      });
      toast.success(`Board ${boardForm.code.toUpperCase()} created`);
      setBoardForm({ name: "", shortName: "", code: "", state: "", boardType: "STATE" });
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create board"));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await curriculumApi.createSession(sessionForm);
      toast.success(`Academic session ${sessionForm.name} created`);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create academic session"));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVersion = async (e) => {
    e.preventDefault();
    if (!versionForm.boardId || !versionForm.classId || !versionForm.academicSessionId) {
      toast.error("Please select Board, Class, and Academic Session");
      return;
    }
    setBusy(true);
    try {
      const res = await curriculumApi.createVersion({
        boardId: versionForm.boardId,
        classId: versionForm.classId,
        academicSessionId: versionForm.academicSessionId,
        versionLabel: versionForm.versionLabel.trim() || undefined,
        cloneFromVersionId: versionForm.cloneFromVersionId || undefined,
        changeSummary: versionForm.changeSummary.trim(),
      });
      const created = res?.data?.version;
      toast.success("Draft curriculum version created");
      setVersionForm({
        boardId: "",
        classId: "",
        academicSessionId: "",
        versionLabel: "",
        cloneFromVersionId: "",
        changeSummary: "",
      });
      await loadAll();
      if (created?._id) setSelectedVersionId(created._id);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create curriculum version"));
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionStatus = async () => {
    if (!confirmState) return;
    setBusy(true);
    try {
      await curriculumApi.transitionVersionStatus(confirmState.versionId, {
        status: confirmState.targetStatus,
      });
      toast.success(`Curriculum version marked ${confirmState.targetStatus}`);
      setConfirmState(null);
      await loadAll();
      await loadVersionDetail(selectedVersionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Status transition failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleAddSubject = async (e) => {
    e.preventDefault();
    if (!selectedVersionId) return;
    setBusy(true);
    try {
      await curriculumApi.createVersionSubject(selectedVersionId, subjectForm);
      toast.success(`Added subject ${subjectForm.name}`);
      setSubjectForm({ name: "", code: "", category: "COMPULSORY" });
      await loadVersionDetail(selectedVersionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to add curriculum subject"));
    } finally {
      setBusy(false);
    }
  };

  const handleAddChapter = async (e) => {
    e.preventDefault();
    if (!selectedVersionId || !chapterForm.curriculumSubjectId) {
      toast.error("Select a curriculum subject first");
      return;
    }
    setBusy(true);
    try {
      const topics = chapterForm.topicsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      await curriculumApi.createVersionChapter(selectedVersionId, {
        curriculumSubjectId: chapterForm.curriculumSubjectId,
        title: chapterForm.title.trim(),
        chapterNumber: chapterForm.chapterNumber.trim(),
        term: chapterForm.term.trim() || null,
        topics,
      });
      toast.success(`Added chapter ${chapterForm.title}`);
      setChapterForm({
        curriculumSubjectId: chapterForm.curriculumSubjectId,
        title: "",
        chapterNumber: "",
        term: "",
        topicsText: "",
      });
      await loadVersionDetail(selectedVersionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to add chapter"));
    } finally {
      setBusy(false);
    }
  };

  const handleCompare = async () => {
    if (!compareBaseId || !compareTargetId) {
      toast.error("Select both a Base and Target curriculum version to compare");
      return;
    }
    setComparing(true);
    try {
      const res = await curriculumApi.compareVersions(compareBaseId, compareTargetId);
      setDiffResult(res?.data?.diff || null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to compare versions"));
    } finally {
      setComparing(false);
    }
  };

  const handleMapQuestion = async () => {
    if (!selectedQuestionId || !mapVersionId || !mapSubjectId || !mapChapterId) {
      toast.error("Select a question, curriculum version, subject, and chapter");
      return;
    }
    setBusy(true);
    try {
      await curriculumApi.mapQuestion({
        questionId: selectedQuestionId,
        curriculumVersionId: mapVersionId,
        curriculumSubjectId: mapSubjectId,
        curriculumChapterId: mapChapterId,
      });
      toast.success("Question mapped as UNVERIFIED — review & verify to activate for students");
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Mapping failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleBulkMapQuestions = async () => {
    if (bulkSelectedQIds.length === 0 || !mapVersionId || !mapSubjectId || !mapChapterId) {
      toast.error("Select questions and a target curriculum version, subject, and chapter");
      return;
    }
    setBusy(true);
    try {
      const res = await curriculumApi.bulkMapQuestions({
        questionIds: bulkSelectedQIds,
        curriculumVersionId: mapVersionId,
        curriculumSubjectId: mapSubjectId,
        curriculumChapterId: mapChapterId,
      });
      const data = res?.data || {};
      setBulkResult(data);
      toast.success(
        `Bulk mapping done: ${data.createdCount || 0} created, ${data.skippedCount || 0} skipped`
      );
      setBulkSelectedQIds([]);
      if (selectedQuestionId) await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Bulk mapping failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyMapping = async (mappingId, verificationStatus) => {
    setBusy(true);
    try {
      await curriculumApi.updateQuestionMapping(mappingId, { verificationStatus });
      toast.success(`Mapping marked ${verificationStatus}`);
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Verification update failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleUnmapQuestion = async (mappingId) => {
    setBusy(true);
    try {
      await curriculumApi.unmapQuestion(mappingId, "Archived via Admin Curriculum Console");
      toast.success("Mapping archived (history & canonical question preserved)");
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not archive mapping"));
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreMapping = async (mappingId) => {
    setBusy(true);
    try {
      await curriculumApi.restoreQuestionMapping(mappingId);
      toast.success("Mapping restored to ACTIVE");
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not restore mapping"));
    } finally {
      setBusy(false);
    }
  };

  const handleMapQuestionToExam = async () => {
    if (!selectedQuestionId || !mapExamId) {
      toast.error("Select a question and an exam");
      return;
    }
    setBusy(true);
    try {
      await curriculumApi.mapQuestionToExam({
        questionId: selectedQuestionId,
        examId: mapExamId,
        role: mapExamRole,
        examYear: mapExamYear ? Number(mapExamYear) : null,
      });
      toast.success("Exam mapping created (pending verification)");
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Exam mapping failed"));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyExamMapping = async (mappingId, verificationStatus) => {
    setBusy(true);
    try {
      await curriculumApi.updateExamMapping(mappingId, { verificationStatus });
      toast.success(`Exam mapping marked ${verificationStatus}`);
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update exam mapping"));
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreExamMapping = async (mappingId) => {
    setBusy(true);
    try {
      await curriculumApi.restoreExamMapping(mappingId);
      toast.success("Exam mapping restored");
      await loadSelectedQuestionMappings(selectedQuestionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not restore exam mapping"));
    } finally {
      setBusy(false);
    }
  };

  const handleAddOfficialSource = async (e) => {
    e.preventDefault();
    if (!selectedVersionId || !sourceForm.title.trim()) return;
    const trimmedUrl = sourceForm.url.trim();
    if (trimmedUrl) {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          toast.error("Official source URL must start with http:// or https://");
          return;
        }
      } catch {
        toast.error("Enter a valid http:// or https:// URL for the official source");
        return;
      }
    }
    setBusy(true);
    try {
      const existingRefs = versionDetail?.version?.sourceReferences || [];
      const nextRefs = [
        ...existingRefs,
        {
          title: sourceForm.title.trim(),
          url: sourceForm.url.trim(),
          issuingAuthority: sourceForm.issuingAuthority.trim(),
          sourceType: sourceForm.sourceType,
          verificationStatus: sourceForm.verificationStatus,
          publishedDate: sourceForm.publishedDate || null,
          effectiveDate: sourceForm.effectiveDate || null,
          notes: sourceForm.notes.trim(),
        },
      ];
      await curriculumApi.updateVersion(selectedVersionId, { sourceReferences: nextRefs });
      toast.success("Official syllabus source attached");
      setSourceForm({
        title: "",
        url: "",
        issuingAuthority: "",
        sourceType: "SYLLABUS",
        publishedDate: "",
        effectiveDate: "",
        verificationStatus: "UNVERIFIED",
        notes: "",
      });
      await loadVersionDetail(selectedVersionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save official source"));
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveOfficialSource = async (idx) => {
    if (!selectedVersionId) return;
    setBusy(true);
    try {
      const existingRefs = versionDetail?.version?.sourceReferences || [];
      const nextRefs = existingRefs.filter((_, i) => i !== idx);
      await curriculumApi.updateVersion(selectedVersionId, { sourceReferences: nextRefs });
      toast.success("Source reference removed");
      await loadVersionDetail(selectedVersionId);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not remove source reference"));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBoardStatus = async (board) => {
    setBusy(true);
    try {
      const nextStatus = board.status === "ARCHIVED" ? "ACTIVE" : "ARCHIVED";
      await curriculumApi.updateBoard(board._id, { status: nextStatus });
      toast.success(`Board ${board.code} marked ${nextStatus}`);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update board status"));
    } finally {
      setBusy(false);
    }
  };

  const versionOptions = useMemo(
    () =>
      versions.map((v) => ({
        value: v._id,
        label: v.versionLabel,
        sublabel: `${v.boardId?.code || ""} • ${v.classId?.name || ""} • ${v.academicSessionId?.name || ""} • ${v.status}`,
      })),
    [versions]
  );

  const isSelectedEditable =
    versionDetail?.version?.status === "DRAFT" ||
    versionDetail?.version?.status === "UNDER_REVIEW";

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-fg">
            Multi-Board Curriculum &amp; Question Mapping
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage boards, classes (6-12), academic sessions, versioned syllabuses, and central Question Bank mappings without duplicating questions.
          </p>
        </div>
      </div>

      <div className="w-full overflow-x-auto pb-1">
        <Tabs
          value={tab}
          onChange={setTab}
          className="min-w-max sm:min-w-0"
          options={[
            { value: "versions", label: `Versions (${versions.length})` },
            { value: "mapper", label: "Question Mapper" },
            { value: "setup", label: `Boards & Sessions (${boards.length})` },
          ]}
        />
      </div>

      {/* TAB 1: CURRICULUM VERSIONS & DIFF */}
      {tab === "versions" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-5 lg:col-span-5">
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <LayersIcon className="h-5 w-5 text-primary" />
                <h2 className="text-base font-extrabold text-fg">Create Draft Curriculum Version</h2>
              </div>
              <form onSubmit={handleCreateVersion} className="space-y-3">
                <PopupSelect
                  label="Education Board"
                  value={versionForm.boardId}
                  onChange={(v) => setVersionForm((p) => ({ ...p, boardId: v }))}
                  options={boards.map((b) => ({
                    value: b._id,
                    label: `${b.shortName || b.code} — ${b.name}`,
                    sublabel: b.boardType,
                  }))}
                  placeholder="Select board..."
                  searchable
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <PopupSelect
                    label="Class / Grade"
                    value={versionForm.classId}
                    onChange={(v) => setVersionForm((p) => ({ ...p, classId: v }))}
                    options={classes.map((c) => ({ value: c._id, label: c.name }))}
                    placeholder="Select class..."
                  />
                  <PopupSelect
                    label="Academic Session"
                    value={versionForm.academicSessionId}
                    onChange={(v) => setVersionForm((p) => ({ ...p, academicSessionId: v }))}
                    options={sessions.map((s) => ({
                      value: s._id,
                      label: s.name,
                      sublabel: s.status,
                    }))}
                    placeholder="Select session..."
                  />
                </div>
                <PopupSelect
                  label="Clone Subjects & Chapters From (Optional)"
                  value={versionForm.cloneFromVersionId}
                  onChange={(v) => setVersionForm((p) => ({ ...p, cloneFromVersionId: v }))}
                  options={[{ value: "", label: "Start empty draft" }, ...versionOptions]}
                  placeholder="Start empty draft"
                  searchable
                />
                <Field label="Version Label (Optional)">
                  <Input
                    value={versionForm.versionLabel}
                    onChange={(e) => setVersionForm((p) => ({ ...p, versionLabel: e.target.value }))}
                    placeholder="e.g. WBBSE Class 10 (2026-27) v1"
                  />
                </Field>
                <Field label="Change Summary">
                  <Input
                    value={versionForm.changeSummary}
                    onChange={(e) => setVersionForm((p) => ({ ...p, changeSummary: e.target.value }))}
                    placeholder="Official notification or revision notes..."
                  />
                </Field>
                <Button type="submit" variant="primary" loading={busy} icon={PlusIcon} className="w-full">
                  Create Draft Version
                </Button>
              </form>
            </Card>

            {/* Compare Versions Card */}
            <Card className="p-5 space-y-3">
              <h2 className="text-base font-extrabold text-fg">Compare Curriculum Versions</h2>
              <PopupSelect
                label="Base Version"
                value={compareBaseId}
                onChange={setCompareBaseId}
                options={versionOptions}
                placeholder="Select older/base version..."
                searchable
              />
              <PopupSelect
                label="Target Version"
                value={compareTargetId}
                onChange={setCompareTargetId}
                options={versionOptions}
                placeholder="Select newer/draft version..."
                searchable
              />
              <Button variant="secondary" loading={comparing} onClick={handleCompare} className="w-full">
                Compare Versions
              </Button>
              {diffResult && (
                <div className="rounded-xl border border-line bg-surface-2/60 p-3 text-xs space-y-2">
                  <p className="font-bold text-fg">
                    Diff Summary: +{diffResult.summary.chaptersAdded} chapters, -{diffResult.summary.chaptersRemoved} removed, {diffResult.summary.chaptersRenamed} renamed, {diffResult.summary.chaptersReordered} reordered
                  </p>
                  {diffResult.chapterChanges.needsManualReview.length > 0 && (
                    <div className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-warning">
                      <span className="font-bold">Manual review required:</span>{" "}
                      {diffResult.chapterChanges.needsManualReview.length} potential chapter rename/replacement(s) flagged.
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          <div className="min-w-0 space-y-5 lg:col-span-7">
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-[240px] flex-1">
                  <PopupSelect
                    label="Inspect Curriculum Version"
                    value={selectedVersionId}
                    onChange={setSelectedVersionId}
                    options={versionOptions}
                    placeholder="Choose a curriculum version..."
                    searchable
                  />
                </div>
                {versionDetail?.version && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[versionDetail.version.status] || "neutral"}>
                      {versionDetail.version.status}
                    </Badge>
                    {versionDetail.version.status === "DRAFT" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setConfirmState({
                            versionId: versionDetail.version._id,
                            targetStatus: "UNDER_REVIEW",
                            title: "Submit Curriculum Version for Review?",
                            body: "Marks this draft as UNDER_REVIEW while keeping it hidden from students until an authorized admin publishes it.",
                          })
                        }
                      >
                        Submit for Review
                      </Button>
                    )}
                    {isSelectedEditable && (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={CheckCircleIcon}
                        disabled={versionDetail.publishValidation && !versionDetail.publishValidation.isReady}
                        onClick={() =>
                          setConfirmState({
                            versionId: versionDetail.version._id,
                            targetStatus: "PUBLISHED",
                            title: "Publish Curriculum Version?",
                            body: "Publishing makes this syllabus active for students. Any previously published version for the same Board, Class, and Session will be safely marked Superseded (never deleted).",
                          })
                        }
                      >
                        Publish
                      </Button>
                    )}
                    {versionDetail.version.status === "PUBLISHED" && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          setConfirmState({
                            versionId: versionDetail.version._id,
                            targetStatus: "ARCHIVED",
                            title: "Archive Curriculum Version?",
                            body: "Historical student attempts and question mappings will remain preserved, but this version will no longer appear for new practice tests.",
                          })
                        }
                      >
                        Archive
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {loadingDetail ? (
                <Skeleton className="h-40 w-full" />
              ) : !versionDetail ? (
                <EmptyState
                  title="No curriculum version selected"
                  description="Create a draft version or pick an existing one above."
                />
              ) : (
                <div className="space-y-4">
                  {isSelectedEditable &&
                    versionDetail.publishValidation &&
                    !versionDetail.publishValidation.isReady && (
                      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-fg">
                        <p className="font-semibold">Publish requirements pending:</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                          {versionDetail.publishValidation.errors.map((errMsg, idx) => (
                            <li key={idx}>{errMsg}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  <div className="rounded-xl border border-line bg-surface-2/50 p-3 text-xs text-muted">
                    <strong className="text-fg">
                      {versionDetail.version.boardId?.name} · {versionDetail.version.classId?.name} · Session {versionDetail.version.academicSessionId?.name}
                    </strong>
                    {versionDetail.version.changeSummary && (
                      <p className="mt-1">{versionDetail.version.changeSummary}</p>
                    )}
                    {!isSelectedEditable && (
                      <p className="mt-1 flex items-center gap-1 text-warning font-semibold">
                        <AlertTriangleIcon className="h-3.5 w-3.5" />
                        Published/Archived versions are immutable. Clone into a new Draft to make syllabus revisions.
                      </p>
                    )}
                  </div>

                  {/* Subjects & Chapters Tree */}
                  <div className="space-y-3">
                    {(versionDetail.subjects || []).length === 0 ? (
                      <p className="text-xs text-muted">No subjects added to this version yet.</p>
                    ) : (
                      versionDetail.subjects.map((sub) => (
                        <div key={sub._id} className="rounded-xl border border-line p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <BookOpenIcon className="h-4 w-4 text-primary" />
                              <span className="text-sm font-bold text-fg">
                                {sub.name} ({sub.code})
                              </span>
                            </div>
                            <Badge tone="neutral">{sub.category}</Badge>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {(sub.chapters || []).length === 0 ? (
                              <span className="text-xs text-subtle">No chapters yet</span>
                            ) : (
                              sub.chapters.map((ch) => (
                                <span
                                  key={ch._id}
                                  className="rounded-lg border border-line bg-surface-2 px-2.5 py-1 text-xs font-medium text-fg"
                                >
                                  {ch.chapterNumber ? `${ch.chapterNumber}. ` : ""}
                                  {ch.title}
                                  {ch.term ? ` (${ch.term})` : ""}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add Subject / Chapter (Draft / Under Review only) */}
                  {isSelectedEditable && (
                    <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                      <form onSubmit={handleAddSubject} className="space-y-2.5">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                          Add Curriculum Subject
                        </h3>
                        <Input
                          required
                          placeholder="Subject Name (e.g. Physical Science)"
                          value={subjectForm.name}
                          onChange={(e) => setSubjectForm((p) => ({ ...p, name: e.target.value }))}
                        />
                        <Input
                          required
                          placeholder="Code (e.g. PHSC)"
                          value={subjectForm.code}
                          onChange={(e) =>
                            setSubjectForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                          }
                        />
                        <PopupSelect
                          value={subjectForm.category}
                          onChange={(v) => setSubjectForm((p) => ({ ...p, category: v }))}
                          options={SUBJECT_CATEGORY_OPTIONS}
                        />
                        <Button type="submit" size="sm" variant="secondary" loading={busy} className="w-full">
                          Add Subject
                        </Button>
                      </form>

                      <form onSubmit={handleAddChapter} className="space-y-2.5">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                          Add Chapter &amp; Topics
                        </h3>
                        <PopupSelect
                          value={chapterForm.curriculumSubjectId}
                          onChange={(v) => setChapterForm((p) => ({ ...p, curriculumSubjectId: v }))}
                          options={(versionDetail.subjects || []).map((s) => ({
                            value: s._id,
                            label: `${s.name} (${s.code})`,
                          }))}
                          placeholder="Select subject..."
                        />
                        <Input
                          required
                          placeholder="Chapter Title"
                          value={chapterForm.title}
                          onChange={(e) => setChapterForm((p) => ({ ...p, title: e.target.value }))}
                        />
                        <Input
                          placeholder="Topics (comma separated, optional)"
                          value={chapterForm.topicsText}
                          onChange={(e) => setChapterForm((p) => ({ ...p, topicsText: e.target.value }))}
                        />
                        <Button type="submit" size="sm" variant="secondary" loading={busy} className="w-full">
                          Add Chapter
                        </Button>
                      </form>
                    </div>
                  )}

                  {/* Official Syllabus Sources */}
                  <div className="space-y-3 rounded-xl border border-line bg-surface-2/40 p-4">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                      Official Syllabus Sources ({versionDetail.version.sourceReferences?.length || 0})
                    </h3>
                    {(versionDetail.version.sourceReferences || []).length === 0 ? (
                      <p className="text-xs text-muted">No official source documents attached yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {(versionDetail.version.sourceReferences || []).map((sr, idx) => (
                          <div
                            key={`${sr.title}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-bold text-fg">
                                {sr.title}{" "}
                                <Badge tone={sr.verificationStatus === "VERIFIED" ? "success" : "warning"}>
                                  {sr.sourceType || "SYLLABUS"} · {sr.verificationStatus || "UNVERIFIED"}
                                </Badge>
                              </p>
                              <p className="text-muted">
                                {sr.issuingAuthority ? `${sr.issuingAuthority} · ` : ""}
                                {sr.url || "No URL"}
                              </p>
                            </div>
                            {isSelectedEditable && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => handleRemoveOfficialSource(idx)}
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {isSelectedEditable && (
                      <form onSubmit={handleAddOfficialSource} className="grid gap-2 sm:grid-cols-2">
                        <Input
                          required
                          placeholder="Official Document Title"
                          value={sourceForm.title}
                          onChange={(e) => setSourceForm((p) => ({ ...p, title: e.target.value }))}
                        />
                        <Input
                          placeholder="Official URL (https://...)"
                          value={sourceForm.url}
                          onChange={(e) => setSourceForm((p) => ({ ...p, url: e.target.value }))}
                        />
                        <Input
                          placeholder="Issuing Authority (e.g. WBCHSE / WBBSE / CBSE)"
                          value={sourceForm.issuingAuthority}
                          onChange={(e) =>
                            setSourceForm((p) => ({ ...p, issuingAuthority: e.target.value }))
                          }
                        />
                        <PopupSelect
                          value={sourceForm.sourceType}
                          onChange={(val) => setSourceForm((p) => ({ ...p, sourceType: val }))}
                          options={[
                            { value: "SYLLABUS", label: "Syllabus" },
                            { value: "NOTIFICATION", label: "Notification" },
                            { value: "CORRIGENDUM", label: "Corrigendum" },
                            { value: "CLARIFICATION", label: "Clarification" },
                            { value: "OTHER", label: "Other" },
                          ]}
                        />
                        <Button type="submit" size="sm" variant="secondary" loading={busy} className="sm:col-span-2">
                          Attach Official Source
                        </Button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: CENTRAL QUESTION MAPPER */}
      {tab === "mapper" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="min-w-0 p-4 sm:p-5 space-y-3 lg:col-span-5">
            <h2 className="text-base font-extrabold text-fg">1. Pick Canonical Question</h2>
            <div className="flex gap-2">
              <Input
                value={qSearch}
                onChange={(e) => setQSearch(e.target.value)}
                placeholder="Search question text, topic, or PYQ..."
              />
              <Button variant="secondary" onClick={loadQuestionsForMapper}>
                Search
              </Button>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-muted">
                Bulk selected: {bulkSelectedQIds.length}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setBulkSelectedQIds(questions.map((q) => q._id))}
                  className="font-bold text-primary hover:underline"
                >
                  Select all
                </button>
                {bulkSelectedQIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBulkSelectedQIds([])}
                    className="font-bold text-muted hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {questions.map((q) => {
                const active = selectedQuestionId === q._id;
                const checked = bulkSelectedQIds.includes(q._id);
                return (
                  <div
                    key={q._id}
                    className={`flex items-start gap-2 rounded-xl border p-3 text-left text-xs transition ${
                      active
                        ? "border-primary bg-primary-soft ring-1 ring-primary/30"
                        : "border-line bg-surface hover:bg-surface-2"
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label="Select question for bulk mapping"
                      checked={checked}
                      onChange={() =>
                        setBulkSelectedQIds((prev) =>
                          prev.includes(q._id)
                            ? prev.filter((id) => id !== q._id)
                            : [...prev, q._id]
                        )
                      }
                      className="mt-1 h-4 w-4 accent-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedQuestionId(q._id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="neutral">{q.type}</Badge>
                        <span className="text-[11px] font-semibold text-muted">
                          {q.language} · {q.difficulty}
                        </span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 font-medium text-fg">
                        {q.content?.text || "(Image-based question)"}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card className="min-w-0 p-4 sm:p-5 space-y-5 lg:col-span-7">
            <h2 className="text-base font-extrabold text-fg">
              2. Map to Curricula &amp; Exams (Zero Duplication)
            </h2>
            {!selectedQuestionId ? (
              <EmptyState
                title="Select a question on the left"
                description="One canonical question can be mapped to multiple boards, classes, chapters, and exam papers."
              />
            ) : (
              <>
                <div className="space-y-3 rounded-xl border border-line p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                    Add Curriculum Mapping
                  </h3>
                  <PopupSelect
                    label="Curriculum Version"
                    value={mapVersionId}
                    onChange={setMapVersionId}
                    options={versionOptions}
                    searchable
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <PopupSelect
                      label="Curriculum Subject"
                      value={mapSubjectId}
                      onChange={setMapSubjectId}
                      options={mapSubjects.map((s) => ({ value: s._id, label: s.name }))}
                    />
                    <PopupSelect
                      label="Curriculum Chapter"
                      value={mapChapterId}
                      onChange={setMapChapterId}
                      options={mapChapters.map((c) => ({ value: c._id, label: c.title }))}
                      searchable
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="primary" size="sm" loading={busy} onClick={handleMapQuestion}>
                      Map Selected Question
                    </Button>
                    {bulkSelectedQIds.length > 0 && (
                      <Button variant="secondary" size="sm" loading={busy} onClick={handleBulkMapQuestions}>
                        Bulk Map ({bulkSelectedQIds.length} questions)
                      </Button>
                    )}
                  </div>
                  {bulkResult && (
                    <p className="text-xs font-semibold text-primary">
                      Last bulk batch: {bulkResult.createdCount || 0} created ·{" "}
                      {bulkResult.skippedCount || 0} skipped · {bulkResult.invalidCount || 0} invalid
                    </p>
                  )}
                </div>

                {/* Curriculum Mappings (Active & Historical Archived) */}
                <div className="space-y-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                    Curriculum Mappings ({questionMappings.length})
                  </h3>
                  {questionMappings.length === 0 ? (
                    <p className="text-xs text-muted">No curriculum mappings yet.</p>
                  ) : (
                    questionMappings.map((m) => (
                      <div
                        key={m._id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-2/50 px-3 py-2 text-xs"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-fg">
                              {m.curriculumVersionId?.boardId?.code} {m.curriculumVersionId?.classId?.name} ({m.curriculumVersionId?.academicSessionId?.name})
                            </p>
                            <Badge tone={m.mappingStatus === "ARCHIVED" ? "danger" : "neutral"}>
                              {m.mappingStatus}
                            </Badge>
                            <Badge
                              tone={
                                m.verificationStatus === "VERIFIED"
                                  ? "success"
                                  : m.verificationStatus === "REJECTED"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {m.verificationStatus}
                            </Badge>
                            {m.mappingSource && (
                              <Badge tone="neutral">{m.mappingSource}</Badge>
                            )}
                          </div>
                          <p className="text-muted">
                            {m.curriculumSubjectId?.name} → {m.curriculumChapterId?.title}
                            {m.verifiedBy?.fullName ? ` · Verified by ${m.verifiedBy.fullName}` : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {m.mappingStatus !== "ARCHIVED" && m.verificationStatus !== "VERIFIED" && (
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => handleVerifyMapping(m._id, "VERIFIED")}
                            >
                              Verify
                            </Button>
                          )}
                          {m.mappingStatus !== "ARCHIVED" && m.verificationStatus !== "REJECTED" && (
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => handleVerifyMapping(m._id, "REJECTED")}
                            >
                              Reject
                            </Button>
                          )}
                          {m.mappingStatus === "ARCHIVED" ? (
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => handleRestoreMapping(m._id)}
                            >
                              Restore
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              variant="ghost"
                              icon={TrashIcon}
                              onClick={() => handleUnmapQuestion(m._id)}
                            >
                              Archive
                            </Button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Exam Mapping */}
                <div className="space-y-3 rounded-xl border border-line p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                    Add Exam / Past-Paper Mapping
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <PopupSelect
                      label="Exam"
                      value={mapExamId}
                      onChange={setMapExamId}
                      options={exams.map((e) => ({ value: e._id, label: e.name, sublabel: e.category }))}
                      searchable
                    />
                    <PopupSelect
                      label="Mapping Role"
                      value={mapExamRole}
                      onChange={setMapExamRole}
                      options={EXAM_ROLE_OPTIONS}
                    />
                    <Field label="Exam Year (Optional)">
                      <Input
                        type="number"
                        placeholder="e.g. 2025"
                        value={mapExamYear}
                        onChange={(e) => setMapExamYear(e.target.value)}
                      />
                    </Field>
                  </div>
                  <Button variant="secondary" size="sm" loading={busy} onClick={handleMapQuestionToExam}>
                    Add Exam Mapping
                  </Button>
                  {examMappings.length > 0 && (
                    <div className="space-y-2 pt-2">
                      {examMappings.map((em) => (
                        <div
                          key={em._id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-fg">
                              {em.examId?.name} · {em.role}
                              {em.examYear ? ` (${em.examYear})` : ""}
                            </span>
                            <Badge tone={em.status === "ARCHIVED" ? "danger" : "neutral"}>
                              {em.status}
                            </Badge>
                            <Badge
                              tone={
                                em.verificationStatus === "VERIFIED"
                                  ? "success"
                                  : em.verificationStatus === "REJECTED"
                                    ? "danger"
                                    : "warning"
                              }
                            >
                              {em.verificationStatus}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {em.status !== "ARCHIVED" && em.verificationStatus !== "VERIFIED" && (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => handleVerifyExamMapping(em._id, "VERIFIED")}
                              >
                                Verify
                              </Button>
                            )}
                            {em.status !== "ARCHIVED" && em.verificationStatus !== "REJECTED" && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => handleVerifyExamMapping(em._id, "REJECTED")}
                              >
                                Reject
                              </Button>
                            )}
                            {em.status === "ARCHIVED" ? (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => handleRestoreExamMapping(em._id)}
                              >
                                Restore
                              </Button>
                            ) : (
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={TrashIcon}
                                onClick={async () => {
                                  setBusy(true);
                                  try {
                                    await curriculumApi.unmapQuestionFromExam(em._id, "Archived via Admin Console");
                                    toast.success("Exam mapping archived");
                                    await loadSelectedQuestionMappings(selectedQuestionId);
                                  } catch (err) {
                                    toast.error(getErrorMessage(err, "Could not archive exam mapping"));
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                              >
                                Archive
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: BOARDS & SESSIONS */}
      {tab === "setup" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 space-y-4">
            <h2 className="text-base font-extrabold text-fg">Education Boards</h2>
            <div className="space-y-2">
              {boards.map((b) => (
                <div
                  key={b._id}
                  className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-bold text-fg">
                      {b.shortName || b.code} <span className="text-xs font-normal text-muted">({b.name})</span>
                    </p>
                    <p className="text-xs text-muted">
                      {b.boardType} {b.state ? `· ${b.state}` : "· National"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={STATUS_TONE[b.status] || "neutral"}>{b.status}</Badge>
                    <Button size="xs" variant="ghost" onClick={() => handleToggleBoardStatus(b)}>
                      {b.status === "ARCHIVED" ? "Restore" : "Archive"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateBoard} className="space-y-3 border-t border-line pt-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">Add New Board</h3>
              <Input
                required
                placeholder="Full Board Name"
                value={boardForm.name}
                onChange={(e) => setBoardForm((p) => ({ ...p, name: e.target.value }))}
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  required
                  placeholder="Unique Code (e.g. ICSE)"
                  value={boardForm.code}
                  onChange={(e) => setBoardForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                />
                <Input
                  placeholder="State (optional)"
                  value={boardForm.state}
                  onChange={(e) => setBoardForm((p) => ({ ...p, state: e.target.value }))}
                />
              </div>
              <PopupSelect
                value={boardForm.boardType}
                onChange={(v) => setBoardForm((p) => ({ ...p, boardType: v }))}
                options={BOARD_TYPE_OPTIONS}
              />
              <Button type="submit" variant="primary" size="sm" loading={busy} className="w-full">
                Create Board
              </Button>
            </form>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-extrabold text-fg">Academic Sessions &amp; Classes</h2>
            <div className="flex flex-wrap gap-1.5">
              {classes.map((c) => (
                <Badge key={c._id} tone="neutral">
                  {c.name}
                </Badge>
              ))}
            </div>
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s._id}
                  className="flex items-center justify-between rounded-xl border border-line px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <p className="font-bold text-fg">{s.name}</p>
                    <p className="text-xs text-muted">{s.code}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {s.isDefault && <Badge tone="primary">Default</Badge>}
                    <Badge tone={STATUS_TONE[s.status] || "neutral"}>{s.status}</Badge>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleCreateSession} className="space-y-3 border-t border-line pt-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                Add Academic Session
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  required
                  placeholder="Name (e.g. 2027-28)"
                  value={sessionForm.name}
                  onChange={(e) => setSessionForm((p) => ({ ...p, name: e.target.value }))}
                />
                <Input
                  required
                  placeholder="Code (e.g. 2027_28)"
                  value={sessionForm.code}
                  onChange={(e) => setSessionForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  type="date"
                  required
                  value={sessionForm.startDate}
                  onChange={(e) => setSessionForm((p) => ({ ...p, startDate: e.target.value }))}
                />
                <Input
                  type="date"
                  required
                  value={sessionForm.endDate}
                  onChange={(e) => setSessionForm((p) => ({ ...p, endDate: e.target.value }))}
                />
              </div>
              <Button type="submit" variant="secondary" size="sm" loading={busy} className="w-full">
                Create Session
              </Button>
            </form>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        description={confirmState?.body || ""}
        confirmLabel="Confirm"
        loading={busy}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleTransitionStatus}
      />
    </div>
  );
}
