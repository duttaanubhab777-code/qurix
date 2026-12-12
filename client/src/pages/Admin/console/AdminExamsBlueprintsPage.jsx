import { useCallback, useEffect, useState } from "react";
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

const EXAM_CATEGORIES = [
  { value: "ENTRANCE", label: "Entrance (JEE / WBJEE / NEET)" },
  { value: "BOARD", label: "Board Exam (WBCHSE / CBSE / ICSE)" },
  { value: "COMPETITIVE", label: "Competitive / Olympiad" },
];

export default function AdminExamsBlueprintsPage() {
  const toast = useToast();
  const [tab, setTab] = useState("blueprints");
  const [exams, setExams] = useState([]);
  const [blueprints, setBlueprints] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Create Exam Sheet
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [examName, setExamName] = useState("");
  const [examCode, setExamCode] = useState("");
  const [examCategory, setExamCategory] = useState("ENTRANCE");
  const [creatingExam, setCreatingExam] = useState(false);

  // Create Blueprint Sheet
  const [bpModalOpen, setBpModalOpen] = useState(false);
  const [bpTitle, setBpTitle] = useState("");
  const [bpExamId, setBpExamId] = useState("");
  const [bpDurationMin, setBpDurationMin] = useState(60);
  const [bpQuestionCount, setBpQuestionCount] = useState(30);
  const [bpMarksPerQ, setBpMarksPerQ] = useState(4);
  const [creatingBp, setCreatingBp] = useState(false);

  const loadAll = useCallback(() => {
    setLoading(true);
    setError("");
    Promise.all([
      catalogueApi.listExams({ limit: 100 }),
      testApi.listBlueprints({ limit: 100 }),
      testApi.listTests({ limit: 50 }).catch(() => ({ data: { tests: [] } })),
    ])
      .then(([exRes, bpRes, testRes]) => {
        setExams(exRes?.data?.exams || []);
        setBlueprints(bpRes?.data?.blueprints || []);
        setTests(testRes?.data?.tests || []);
      })
      .catch((err) =>
        setError(getErrorMessage(err, "Could not load exams & blueprints"))
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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

  const handleCreateBlueprint = async (e) => {
    e.preventDefault();
    if (!bpTitle.trim()) return;
    setCreatingBp(true);
    const qCount = Math.max(1, Number(bpQuestionCount) || 30);
    const posMarks = Math.max(1, Number(bpMarksPerQ) || 4);
    try {
      await testApi.createBlueprint({
        title: bpTitle.trim(),
        domain: "ACADEMIC",
        ...(bpExamId && { examId: bpExamId }),
        durationSeconds: Math.max(300, (Number(bpDurationMin) || 60) * 60),
        totalMarks: qCount * posMarks,
        sections: [
          {
            key: "SECTION_A",
            title: "Section A",
            order: 1,
            questionCount: qCount,
            allowedTypes: ["SINGLE_CORRECT", "NUMERICAL"],
            marks: { positive: posMarks, negative: 1 },
          },
        ],
      });
      toast.success(`Blueprint "${bpTitle.trim()}" created.`);
      setBpModalOpen(false);
      setBpTitle("");
      loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create blueprint"));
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
            Manage official target exams, blueprint templates, and published assessments.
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
            onClick={() => setBpModalOpen(true)}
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
              description="Create a blueprint to define section counts, duration, and marking schemes."
            />
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {blueprints.map((bp) => (
              <Card key={bp._id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="primary">{bp.domain}</Badge>
                  <span className="text-xs font-bold text-fg">
                    {bp.totalMarks} Marks
                  </span>
                </div>
                <h2 className="text-base font-bold text-fg">{bp.title}</h2>
                <div className="flex flex-wrap gap-3 text-xs text-fg-muted">
                  <span className="inline-flex items-center gap-1">
                    <ClockIcon className="h-3.5 w-3.5" />
                    {formatDuration(bp.durationSeconds)}
                  </span>
                  <span>{bp.sections?.length || 0} section(s)</span>
                </div>
              </Card>
            ))}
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
              <Badge tone={t.isPublished === false ? "warning" : "success"}>
                {t.isPublished === false ? "Draft" : "Active"}
              </Badge>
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

      {/* Create Blueprint Sheet */}
      <Sheet open={bpModalOpen} onClose={() => setBpModalOpen(false)} title="Create Exam Blueprint">
        <form onSubmit={handleCreateBlueprint} className="space-y-4">
          <Field label="Blueprint Title" htmlFor="new-bp-title">
            <Input
              id="new-bp-title"
              required
              value={bpTitle}
              onChange={(e) => setBpTitle(e.target.value)}
              placeholder="e.g. JEE Main Physics Sprint"
            />
          </Field>
          <PopupSelect
            label="Linked Exam (Optional)"
            value={bpExamId}
            onChange={setBpExamId}
            options={[
              { value: "", label: "None / General" },
              ...exams.map((ex) => ({ value: ex._id, label: ex.name, sublabel: ex.code })),
            ]}
          />
          <div className="grid grid-cols-3 gap-3">
            <Field label="Minutes" htmlFor="bp-min">
              <Input
                id="bp-min"
                type="number"
                min={5}
                max={300}
                value={bpDurationMin}
                onChange={(e) => setBpDurationMin(e.target.value)}
              />
            </Field>
            <Field label="Questions" htmlFor="bp-qs">
              <Input
                id="bp-qs"
                type="number"
                min={1}
                max={200}
                value={bpQuestionCount}
                onChange={(e) => setBpQuestionCount(e.target.value)}
              />
            </Field>
            <Field label="Marks / Q" htmlFor="bp-marks">
              <Input
                id="bp-marks"
                type="number"
                min={1}
                max={20}
                value={bpMarksPerQ}
                onChange={(e) => setBpMarksPerQ(e.target.value)}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBpModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={creatingBp}>
              Create Blueprint
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
