import { useCallback, useEffect, useMemo, useState } from "react";
import { useToast } from "../../../context/ToastContext.jsx";
import { catalogueApi } from "../../../services/catalogue.api.js";
import { testApi } from "../../../services/test.api.js";
import { formatDuration, getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Tabs,
  Field,
  Input,
  Sheet,
  Skeleton,
  EmptyState,
  ErrorState,
  PopupSelect,
} from "../../../components/ui/index.js";
import { LayersIcon, PlusIcon, ClockIcon } from "../../../components/ui/Icons.jsx";
import BlueprintEditorSheet from "./BlueprintEditorSheet.jsx";

const EXAM_CATEGORIES = [
  { value: "COMPETITIVE", label: "Competitive / Entrance (JEE / WBJEE / NEET)" },
  { value: "BOARD", label: "Board Exam (WBCHSE / CBSE / ICSE)" },
  { value: "OTHER", label: "Other / Olympiad" },
];

const extractId = (val) => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.id || "");
  return String(val);
};

export default function AdminExamsBlueprintsPage() {
  const toast = useToast();
  const [tab, setTab] = useState("blueprints");
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [blueprints, setBlueprints] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create Exam Sheet
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [examName, setExamName] = useState("");
  const [examCode, setExamCode] = useState("");
  const [examCategory, setExamCategory] = useState("COMPETITIVE");
  const [creatingExam, setCreatingExam] = useState(false);

  // Create / Edit Blueprint Sheet
  const [bpModalOpen, setBpModalOpen] = useState(false);
  const [creatingBp, setCreatingBp] = useState(false);
  const [editingBp, setEditingBp] = useState(null);
  const [bpActionId, setBpActionId] = useState(null);

  const loadAll = useCallback(() => {
    setLoading(true);
    setError("");
    Promise.all([
      catalogueApi.listExams({ limit: 100 }),
      testApi.listBlueprints({ limit: 100 }),
      testApi.listTests({ limit: 50 }).catch(() => ({ data: { tests: [] } })),
      (typeof catalogueApi.listSubjects === "function"
        ? catalogueApi.listSubjects({ isActive: true, limit: 200 })
        : Promise.resolve({ data: { subjects: [] } })
      ).catch(() => ({ data: { subjects: [] } })),
      (typeof catalogueApi.listChapters === "function"
        ? catalogueApi.listChapters({ isActive: true, limit: 500 })
        : Promise.resolve({ data: { chapters: [] } })
      ).catch(() => ({ data: { chapters: [] } })),
    ])
      .then(([exRes, bpRes, testRes, subRes, chRes]) => {
        setExams(exRes?.data?.exams || []);
        setBlueprints(bpRes?.data?.blueprints || []);
        setTests(testRes?.data?.tests || []);
        setSubjects(subRes?.data?.subjects || []);
        setChapters(chRes?.data?.chapters || []);
      })
      .catch((err) =>
        setError(getErrorMessage(err, "Could not load exams & blueprints"))
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const subjectNameMap = useMemo(() => {
    const map = new Map();
    for (const s of subjects) {
      map.set(String(s._id), s.name);
    }
    return map;
  }, [subjects]);

  const handleCreateExam = async (e) => {
    e.preventDefault();
    if (!examName.trim() || !examCode.trim()) return;
    setCreatingExam(true);
    try {
      await catalogueApi.createExam({
        name: examName.trim(),
        code: examCode.trim().toUpperCase(),
        category: examCategory,
      });
      toast.success(`Exam "${examName.trim()}" created.`);
      setExamModalOpen(false);
      setExamName("");
      setExamCode("");
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create exam"));
    } finally {
      setCreatingExam(false);
    }
  };

  const openCreateBpModal = () => {
    setEditingBp(null);
    setBpModalOpen(true);
  };

  const openEditBpModal = (bp) => {
    setEditingBp(bp);
    setBpModalOpen(true);
  };

  const handleBlueprintStatus = async (bp, nextStatus) => {
    setBpActionId(bp._id);
    try {
      await testApi.updateBlueprintStatus(bp._id, nextStatus);
      toast.success(`Blueprint "${bp.title}" marked as ${nextStatus}.`);
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update blueprint status"));
    } finally {
      setBpActionId(null);
    }
  };

  const handleDeleteBlueprint = async (bp) => {
    setBpActionId(bp._id);
    try {
      await testApi.deleteBlueprint(bp._id);
      toast.success(`Blueprint "${bp.title}" deleted.`);
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete blueprint"));
    } finally {
      setBpActionId(null);
    }
  };

  const handleSaveBlueprint = async ({ mode, id, payload }) => {
    setCreatingBp(true);
    try {
      if (mode === "edit") {
        const res = await testApi.updateBlueprint(id, payload);
        const saved = res?.data?.blueprint;
        if (editingBp?.status === "PUBLISHED" && saved?.version) {
          toast.success(
            `Created Draft v${saved.version} for "${payload.title}". Publish it when ready.`
          );
        } else {
          toast.success(`Blueprint "${payload.title}" updated.`);
        }
      } else {
        await testApi.createBlueprint(payload);
        toast.success(`Blueprint "${payload.title}" created.`);
      }
      setBpModalOpen(false);
      setEditingBp(null);
      loadAll();
    } catch (err) {
      toast.error(
        getErrorMessage(
          err,
          mode === "edit" ? "Could not update blueprint" : "Could not create blueprint"
        )
      );
    } finally {
      setCreatingBp(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
            Exams, Blueprints &amp; Tests
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Manage official target exams, blueprint templates, syllabus chapters, and published
            assessments.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<PlusIcon className="h-4 w-4" />}
            onClick={() => setExamModalOpen(true)}
          >
            New Exam
          </Button>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<PlusIcon className="h-4 w-4" />}
            onClick={openCreateBpModal}
          >
            New Blueprint
          </Button>
        </div>
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "blueprints", label: `Blueprints (${blueprints.length})` },
          { value: "exams", label: `Exams (${exams.length})` },
          { value: "tests", label: `Tests (${tests.length})` },
        ]}
        className="w-full sm:w-auto"
      />

      {error && (
        <ErrorState
          title="Could not load exams & blueprints"
          description={error}
          onRetry={loadAll}
        />
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="space-y-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-48" />
            </Card>
          ))}
        </div>
      ) : tab === "blueprints" ? (
        blueprints.length === 0 ? (
          <Card>
            <EmptyState
              icon={<LayersIcon className="h-7 w-7" />}
              title="No blueprints yet"
              description="Create a blueprint to define section counts, syllabus chapters, duration, and marking schemes."
            />
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {blueprints.map((bp) => {
              const statusTone =
                bp.status === "PUBLISHED"
                  ? "success"
                  : bp.status === "ARCHIVED"
                  ? "neutral"
                  : "warning";
              const busy = bpActionId === bp._id;

              const linkedExamName =
                typeof bp.examId === "object" ? bp.examId?.name || bp.examId?.code : "";

              const bpSubjectIds = new Set();
              let specificChapterCount = 0;
              for (const sec of bp.sections || []) {
                for (const sid of sec.selectionRules?.subjectIds || []) {
                  bpSubjectIds.add(extractId(sid));
                }
                specificChapterCount += (sec.selectionRules?.chapterIds || []).length;
              }
              const subjectNames = [...bpSubjectIds]
                .map((id) => subjectNameMap.get(id))
                .filter(Boolean);

              return (
                <Card key={bp._id} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="primary">{bp.domain}</Badge>
                      <Badge tone={statusTone}>{bp.status || "DRAFT"}</Badge>
                      {linkedExamName ? <Badge tone="info">{linkedExamName}</Badge> : null}
                      {Array.isArray(bp.classLevels) && bp.classLevels.length > 0 ? (
                        <Badge tone="neutral">Class {bp.classLevels.join(" & ")}</Badge>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs font-bold text-fg">
                      {bp.totalMarks} Marks
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-fg">{bp.title}</h2>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
                    <span className="inline-flex items-center gap-1">
                      <ClockIcon className="h-3.5 w-3.5" />
                      {formatDuration(bp.durationSeconds)}
                    </span>
                    <span>{bp.sections?.length || 0} section(s)</span>
                    {bp.version ? <span>v{bp.version}</span> : null}
                    <span>
                      {specificChapterCount > 0
                        ? `${specificChapterCount} specific chapter(s)`
                        : "All active chapters"}
                    </span>
                  </div>

                  {subjectNames.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {subjectNames.map((name) => (
                        <span
                          key={name}
                          className="rounded-lg border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-fg"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {bp.status !== "PUBLISHED" ? (
                      <Button
                        size="xs"
                        variant="primary"
                        loading={busy}
                        onClick={() => handleBlueprintStatus(bp, "PUBLISHED")}
                      >
                        Publish
                      </Button>
                    ) : (
                      <Button
                        size="xs"
                        variant="secondary"
                        loading={busy}
                        onClick={() => handleBlueprintStatus(bp, "ARCHIVED")}
                      >
                        Archive
                      </Button>
                    )}
                    <Button
                      size="xs"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => openEditBpModal(bp)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="xs"
                      variant="danger"
                      disabled={busy}
                      onClick={() => handleDeleteBlueprint(bp)}
                    >
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : tab === "exams" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {exams.map((ex) => (
            <Card key={ex._id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="info">{ex.code}</Badge>
                <Badge tone="neutral">{ex.category || "EXAM"}</Badge>
              </div>
              <h2 className="text-base font-bold text-fg">{ex.name}</h2>
            </Card>
          ))}
        </div>
      ) : tests.length === 0 ? (
        <Card>
          <EmptyState
            icon={<LayersIcon className="h-7 w-7" />}
            title="No tests found"
            description="Generated and manual tests will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {tests.map((t) => (
            <Card key={t._id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-fg">{t.title}</h2>
                <p className="text-xs text-fg-muted">
                  {t.domain} • {t.totalMarks} Marks • {formatDuration(t.durationSeconds)}
                </p>
              </div>
              {(() => {
                const st = String(t.status || "").toUpperCase();
                if (st === "ARCHIVED") {
                  return <Badge tone="neutral">Archived</Badge>;
                }
                if (st === "DRAFT") {
                  return <Badge tone="warning">Draft</Badge>;
                }
                if (t.isPublic === false) {
                  return <Badge tone="info">Private</Badge>;
                }
                return <Badge tone="success">Published</Badge>;
              })()}
            </Card>
          ))}
        </div>
      )}

      {/* Create Exam Sheet */}
      <Sheet open={examModalOpen} onClose={() => setExamModalOpen(false)} title="Create Target Exam">
        <form onSubmit={handleCreateExam} className="space-y-4">
          <Field label="Exam Name" htmlFor="new-exam-name">
            <Input
              id="new-exam-name"
              required
              value={examName}
              onChange={(e) => setExamName(e.target.value)}
              placeholder="e.g. WBJEE 2026"
            />
          </Field>
          <Field label="Short Code" htmlFor="new-exam-code">
            <Input
              id="new-exam-code"
              required
              value={examCode}
              onChange={(e) => setExamCode(e.target.value)}
              placeholder="e.g. WBJEE"
            />
          </Field>
          <PopupSelect
            label="Category"
            value={examCategory}
            onChange={setExamCategory}
            options={EXAM_CATEGORIES}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setExamModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={creatingExam}>
              Create Exam
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Create / Edit Blueprint Sheet (Mobile + Desktop Responsive Multi-Section & Syllabus Editor) */}
      <BlueprintEditorSheet
        open={bpModalOpen}
        onClose={() => {
          setBpModalOpen(false);
          setEditingBp(null);
        }}
        editingBp={editingBp}
        exams={exams}
        subjects={subjects}
        chapters={chapters}
        saving={creatingBp}
        onSubmit={handleSaveBlueprint}
      />
    </div>
  );
}
