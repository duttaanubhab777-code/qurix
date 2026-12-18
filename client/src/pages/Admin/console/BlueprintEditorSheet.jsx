import { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Button,
  Field,
  Input,
  PopupSelect,
  Sheet,
} from "../../../components/ui/index.js";
import { PlusIcon } from "../../../components/ui/Icons.jsx";

const QUESTION_TYPE_OPTIONS = [
  { value: "SINGLE_CORRECT", label: "Single MCQ" },
  { value: "MULTIPLE_CORRECT", label: "Multi MCQ" },
  { value: "NUMERICAL", label: "Numerical" },
  { value: "INTEGER", label: "Integer" },
  { value: "SHORT_ANSWER", label: "Short Ans" },
  { value: "LONG_ANSWER", label: "Long Ans" },
  { value: "ASSERTION_REASON", label: "Assertion" },
  { value: "TRUE_FALSE", label: "True/False" },
];

const extractId = (val) => {
  if (!val) return "";
  if (typeof val === "object") return String(val._id || val.id || "");
  return String(val);
};

const normalizeKey = (raw, fallback) => {
  const cleaned = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return cleaned.length >= 2 ? cleaned : fallback;
};

const makeDefaultSection = (index = 0) => {
  const letter = String.fromCharCode(65 + (index % 26));
  const suffix = index >= 26 ? `_${index + 1}` : "";
  return {
    localId: `sec_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    key: `SECTION_${letter}${suffix}`,
    title: `Section ${letter}${suffix}`,
    questionCount: index === 0 ? 30 : 10,
    attemptLimit: "",
    positive: 4,
    negative: 1,
    partial: 0,
    strategy: "EXACT_MATCH",
    evaluationMode: "AUTO",
    sectionTimeLimitSec: null,
    questionTypes: ["SINGLE_CORRECT", "NUMERICAL"],
    subjectIds: [],
    chapterIds: [],
    extraSelectionRules: {},
  };
};

const sectionFromBlueprint = (sec, index) => {
  const rules = sec?.selectionRules || {};
  const {
    subjectIds = [],
    chapterIds = [],
    questionTypes = ["SINGLE_CORRECT", "NUMERICAL"],
    ...restRules
  } = rules;
  return {
    localId: `sec_existing_${index}_${sec?.key || index}`,
    key: sec?.key || `SECTION_${String.fromCharCode(65 + (index % 26))}`,
    title: sec?.title || `Section ${index + 1}`,
    questionCount: Number(sec?.questionCount) || 10,
    attemptLimit:
      sec?.attemptLimit !== null && sec?.attemptLimit !== undefined
        ? String(sec.attemptLimit)
        : "",
    positive: sec?.marking?.positive ?? 4,
    negative: sec?.marking?.negative ?? 1,
    partial: sec?.marking?.partial ?? 0,
    strategy: sec?.marking?.strategy || "EXACT_MATCH",
    evaluationMode: sec?.evaluationMode || "AUTO",
    sectionTimeLimitSec: sec?.sectionTimeLimitSec ?? null,
    questionTypes:
      Array.isArray(questionTypes) && questionTypes.length > 0
        ? questionTypes
        : ["SINGLE_CORRECT", "NUMERICAL"],
    subjectIds: (subjectIds || []).map(extractId).filter(Boolean),
    chapterIds: (chapterIds || []).map(extractId).filter(Boolean),
    extraSelectionRules: restRules,
  };
};

const computeSectionMarks = (sec) => {
  const qCount = Math.max(1, Number(sec.questionCount) || 1);
  const rawLimit =
    sec.attemptLimit !== "" && sec.attemptLimit !== null && sec.attemptLimit !== undefined
      ? Number(sec.attemptLimit)
      : null;
  const effective = rawLimit && rawLimit >= 1 && rawLimit <= qCount ? rawLimit : qCount;
  const pos = Math.max(0, Number(sec.positive) || 0);
  return effective * pos;
};

export default function BlueprintEditorSheet({
  open,
  onClose,
  editingBp,
  exams = [],
  subjects = [],
  chapters = [],
  saving = false,
  onSubmit,
}) {
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [examId, setExamId] = useState("");
  const [classLevels, setClassLevels] = useState([]);
  const [durationMin, setDurationMin] = useState(60);
  const [sections, setSections] = useState([makeDefaultSection(0)]);
  const [chapterSearchBySec, setChapterSearchBySec] = useState({});
  const [collapsedBySec, setCollapsedBySec] = useState({});
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    if (!open) return;
    setValidationError("");
    setChapterSearchBySec({});
    setCollapsedBySec({});
    if (editingBp) {
      setTitle(editingBp.title || "");
      setCode(editingBp.code || "");
      setExamId(extractId(editingBp.examId));
      setClassLevels(Array.isArray(editingBp.classLevels) ? editingBp.classLevels.map(String) : []);
      setDurationMin(Math.max(5, Math.round((editingBp.durationSeconds || 3600) / 60)));
      const loadedSections =
        Array.isArray(editingBp.sections) && editingBp.sections.length > 0
          ? editingBp.sections.map(sectionFromBlueprint)
          : [makeDefaultSection(0)];
      setSections(loadedSections);
    } else {
      setTitle("");
      setCode("");
      setExamId("");
      setClassLevels([]);
      setDurationMin(60);
      setSections([makeDefaultSection(0)]);
    }
  }, [open, editingBp]);

  const subjectMap = useMemo(() => {
    const map = new Map();
    for (const s of subjects) {
      map.set(String(s._id), s);
    }
    return map;
  }, [subjects]);

  const totalMarks = useMemo(
    () => sections.reduce((sum, sec) => sum + computeSectionMarks(sec), 0),
    [sections]
  );

  const totalQuestions = useMemo(
    () => sections.reduce((sum, sec) => sum + Math.max(1, Number(sec.questionCount) || 1), 0),
    [sections]
  );

  const updateSection = (localId, updater) => {
    setSections((prev) =>
      prev.map((sec) =>
        sec.localId === localId
          ? typeof updater === "function"
            ? updater(sec)
            : { ...sec, ...updater }
          : sec
      )
    );
  };

  const handleAddSection = () => {
    const nextSec = makeDefaultSection(sections.length);
    setSections((prev) => [...prev, nextSec]);
  };

  const handleRemoveSection = (localId) => {
    if (sections.length <= 1) return;
    setSections((prev) => prev.filter((s) => s.localId !== localId));
  };

  const toggleQuestionType = (localId, qType) => {
    updateSection(localId, (sec) => {
      const exists = sec.questionTypes.includes(qType);
      if (exists && sec.questionTypes.length <= 1) return sec;
      const nextTypes = exists
        ? sec.questionTypes.filter((t) => t !== qType)
        : [...sec.questionTypes, qType];
      return { ...sec, questionTypes: nextTypes };
    });
  };

  const toggleSubject = (localId, subjectId) => {
    updateSection(localId, (sec) => {
      const sid = String(subjectId);
      const exists = sec.subjectIds.includes(sid);
      const nextSubjectIds = exists
        ? sec.subjectIds.filter((id) => id !== sid)
        : [...sec.subjectIds, sid];

      // Prune chapters that no longer belong to any selected subject (when subjects remain selected)
      let nextChapterIds = sec.chapterIds;
      if (nextSubjectIds.length > 0) {
        const allowedChapterIds = new Set(
          chapters
            .filter((ch) => nextSubjectIds.includes(extractId(ch.subjectId)))
            .map((ch) => String(ch._id))
        );
        nextChapterIds = sec.chapterIds.filter((cid) => allowedChapterIds.has(cid));
      }
      return { ...sec, subjectIds: nextSubjectIds, chapterIds: nextChapterIds };
    });
  };

  const toggleChapter = (localId, chapterId) => {
    updateSection(localId, (sec) => {
      const cid = String(chapterId);
      const exists = sec.chapterIds.includes(cid);
      const nextChapterIds = exists
        ? sec.chapterIds.filter((id) => id !== cid)
        : [...sec.chapterIds, cid];
      return { ...sec, chapterIds: nextChapterIds };
    });
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setValidationError("");

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      setValidationError("Blueprint title must be at least 3 characters.");
      return;
    }

    const usedKeys = new Set();
    const formattedSections = [];

    for (let i = 0; i < sections.length; i += 1) {
      const sec = sections[i];
      const qCount = Math.max(1, Math.min(300, parseInt(sec.questionCount, 10) || 1));
      const rawLimit =
        sec.attemptLimit !== "" && sec.attemptLimit !== null && sec.attemptLimit !== undefined
          ? parseInt(sec.attemptLimit, 10)
          : null;

      if (rawLimit !== null && (Number.isNaN(rawLimit) || rawLimit < 1 || rawLimit > qCount)) {
        setValidationError(
          `Section "${sec.title || i + 1}": Attempt limit must be between 1 and ${qCount}.`
        );
        return;
      }

      const key = normalizeKey(sec.key, `SECTION_${i + 1}`);
      if (usedKeys.has(key)) {
        setValidationError(`Duplicate section key "${key}". Please give each section a unique key.`);
        return;
      }
      usedKeys.add(key);

      const posMarks = Math.max(0, Number(sec.positive) || 0);
      const negMarks = Math.max(0, Number(sec.negative) || 0);
      const partialMarks = Math.max(0, Number(sec.partial) || 0);

      formattedSections.push({
        key,
        title: (sec.title || `Section ${i + 1}`).trim(),
        order: i + 1,
        questionCount: qCount,
        attemptLimit: rawLimit,
        ...(sec.sectionTimeLimitSec ? { sectionTimeLimitSec: sec.sectionTimeLimitSec } : {}),
        selectionRules: {
          ...sec.extraSelectionRules,
          subjectIds: sec.subjectIds,
          chapterIds: sec.chapterIds,
          questionTypes:
            sec.questionTypes.length > 0 ? sec.questionTypes : ["SINGLE_CORRECT", "NUMERICAL"],
        },
        marking: {
          positive: posMarks,
          negative: negMarks,
          partial: partialMarks,
          strategy: sec.strategy || "EXACT_MATCH",
        },
        evaluationMode: sec.evaluationMode || "AUTO",
      });
    }

    const computedTotal = formattedSections.reduce((sum, s) => {
      const eff = s.attemptLimit ? s.attemptLimit : s.questionCount;
      return sum + eff * s.marking.positive;
    }, 0);

    if (computedTotal < 1) {
      setValidationError("Total marks must be at least 1.");
      return;
    }

    const derivedCode = (code.trim() || trimmedTitle)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60);
    const safeCode =
      derivedCode.length >= 2 ? derivedCode : `BP_${Date.now().toString().slice(-6)}`;
    const durationSeconds = Math.max(60, Math.min(21600, (Number(durationMin) || 60) * 60));

    if (editingBp) {
      await onSubmit({
        mode: "edit",
        id: editingBp._id,
        payload: {
          title: trimmedTitle,
          examId: examId || null,
          classLevels,
          durationSeconds,
          totalMarks: computedTotal,
          sections: formattedSections,
        },
      });
    } else {
      await onSubmit({
        mode: "create",
        payload: {
          title: trimmedTitle,
          code: safeCode,
          domain: "ACADEMIC",
          ...(examId && { examId }),
          classLevels,
          durationSeconds,
          totalMarks: computedTotal,
          sections: formattedSections,
        },
      });
    }
  };

  const formId = "blueprint-editor-form";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editingBp ? "Edit Exam Blueprint" : "Create Exam Blueprint"}
      subtitle="Configure exam pattern, sections, marking scheme, and syllabus chapters."
      maxWidth="sm:max-w-3xl"
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
            <Badge tone="primary">{sections.length} Section(s)</Badge>
            <Badge tone="info">{totalQuestions} Qs</Badge>
            <Badge tone="success">{totalMarks} Total Marks</Badge>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form={formId} variant="primary" loading={saving}>
              {editingBp ? "Save Blueprint" : "Create Blueprint"}
            </Button>
          </div>
        </div>
      }
    >
      <form id={formId} onSubmit={handleFormSubmit} className="space-y-5">
        {editingBp?.status === "PUBLISHED" && (
          <div className="rounded-2xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-fg">
            <span className="font-bold">Published Blueprint (v{editingBp.version || 1}):</span>{" "}
            Saving changes will create a new Draft version (v{(editingBp.version || 1) + 1}) so
            active tests using v{editingBp.version || 1} stay intact.
          </div>
        )}

        {validationError && (
          <div className="rounded-2xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-semibold text-danger">
            {validationError}
          </div>
        )}

        {/* Basic Blueprint Metadata */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Blueprint Title" htmlFor="new-bp-title">
            <Input
              id="new-bp-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. JEE Main Physics Sprint"
            />
          </Field>
          <Field label="Blueprint Code" htmlFor="new-bp-code">
            <Input
              id="new-bp-code"
              value={code}
              disabled={Boolean(editingBp)}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. JEE_MAIN_PHYSICS (auto-generated if blank)"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <PopupSelect
            label="Linked Exam (Optional)"
            value={examId}
            onChange={setExamId}
            options={[
              { value: "", label: "None / General" },
              ...exams.map((ex) => ({
                value: ex._id,
                label: ex.name,
                sublabel: ex.code,
              })),
            ]}
          />
          <Field label="Duration (Minutes)" htmlFor="bp-min">
            <Input
              id="bp-min"
              type="number"
              min={1}
              max={360}
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Target Classes (leave empty for All Classes)">
          <div className="flex flex-wrap gap-2">
            {["11", "12"].map((cls) => {
              const active = classLevels.includes(cls);
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() =>
                    setClassLevels((prev) =>
                      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls].sort()
                    )
                  }
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-fg"
                      : "border-line bg-surface text-fg-muted hover:text-fg"
                  }`}
                >
                  Class {cls}
                </button>
              );
            })}
          </div>
        </Field>

        {/* Sections & Syllabus Builder */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-fg">Sections &amp; Syllabus</h4>
              <p className="text-xs text-muted">
                Assign subjects &amp; chapters per section. Leave chapters unselected to include all
                active chapters automatically.
              </p>
            </div>
            <Button
              type="button"
              size="xs"
              variant="secondary"
              leftIcon={<PlusIcon className="h-3.5 w-3.5" />}
              onClick={handleAddSection}
            >
              Add Section
            </Button>
          </div>

          <div className="space-y-3">
            {sections.map((sec, idx) => {
              const secMarks = computeSectionMarks(sec);
              const isCollapsed = Boolean(collapsedBySec[sec.localId]);
              const searchQuery = (chapterSearchBySec[sec.localId] || "").trim().toLowerCase();

              const scopedChapters =
                sec.subjectIds.length > 0
                  ? chapters.filter((ch) => sec.subjectIds.includes(extractId(ch.subjectId)))
                  : chapters;

              const visibleChapters = searchQuery
                ? scopedChapters.filter((ch) =>
                    String(ch.title || "").toLowerCase().includes(searchQuery)
                  )
                : scopedChapters;

              return (
                <div
                  key={sec.localId}
                  className="rounded-2xl border border-line bg-surface-2/40 p-3 sm:p-4 space-y-3"
                >
                  {/* Section Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedBySec((prev) => ({
                          ...prev,
                          [sec.localId]: !prev[sec.localId],
                        }))
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <Badge tone="primary">#{idx + 1}</Badge>
                      <span className="truncate text-sm font-bold text-fg">
                        {sec.title || `Section ${idx + 1}`}
                      </span>
                      <span className="text-xs text-muted">
                        • {sec.questionCount} Qs • {secMarks} Marks
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedBySec((prev) => ({
                            ...prev,
                            [sec.localId]: !prev[sec.localId],
                          }))
                        }
                        className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-muted hover:text-fg"
                      >
                        {isCollapsed ? "Expand" : "Collapse"}
                      </button>
                      {sections.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSection(sec.localId)}
                          className="rounded-lg border border-danger/30 bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger hover:bg-danger/20"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {!isCollapsed && (
                    <div className="space-y-3.5 pt-1">
                      {/* Title & Key */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <Field label="Section Title" htmlFor={`sec-title-${sec.localId}`}>
                          <Input
                            id={`sec-title-${sec.localId}`}
                            required
                            value={sec.title}
                            onChange={(e) =>
                              updateSection(sec.localId, { title: e.target.value })
                            }
                            placeholder="e.g. Mathematics Section A"
                          />
                        </Field>
                        <Field label="Section Key" htmlFor={`sec-key-${sec.localId}`}>
                          <Input
                            id={`sec-key-${sec.localId}`}
                            required
                            value={sec.key}
                            onChange={(e) =>
                              updateSection(sec.localId, {
                                key: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "_"),
                              })
                            }
                            placeholder="e.g. MATH_SEC_A"
                          />
                        </Field>
                      </div>

                      {/* Counts & Marking */}
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <Field label="Questions" htmlFor={`sec-qs-${sec.localId}`}>
                          <Input
                            id={`sec-qs-${sec.localId}`}
                            type="number"
                            min={1}
                            max={300}
                            value={sec.questionCount}
                            onChange={(e) =>
                              updateSection(sec.localId, { questionCount: e.target.value })
                            }
                          />
                        </Field>
                        <Field label="Attempt Limit" htmlFor={`sec-limit-${sec.localId}`}>
                          <Input
                            id={`sec-limit-${sec.localId}`}
                            type="number"
                            min={1}
                            max={Math.max(1, Number(sec.questionCount) || 300)}
                            value={sec.attemptLimit}
                            onChange={(e) =>
                              updateSection(sec.localId, { attemptLimit: e.target.value })
                            }
                            placeholder="Optional"
                          />
                        </Field>
                        <Field label="+ Marks" htmlFor={`sec-pos-${sec.localId}`}>
                          <Input
                            id={`sec-pos-${sec.localId}`}
                            type="number"
                            step="0.25"
                            min={0}
                            max={100}
                            value={sec.positive}
                            onChange={(e) =>
                              updateSection(sec.localId, { positive: e.target.value })
                            }
                          />
                        </Field>
                        <Field label="- Negative" htmlFor={`sec-neg-${sec.localId}`}>
                          <Input
                            id={`sec-neg-${sec.localId}`}
                            type="number"
                            step="0.25"
                            min={0}
                            max={100}
                            value={sec.negative}
                            onChange={(e) =>
                              updateSection(sec.localId, { negative: e.target.value })
                            }
                          />
                        </Field>
                      </div>

                      {/* Question Types */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-fg">Question Types</div>
                        <div className="flex flex-wrap gap-1.5">
                          {QUESTION_TYPE_OPTIONS.map((opt) => {
                            const active = sec.questionTypes.includes(opt.value);
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => toggleQuestionType(sec.localId, opt.value)}
                                className={`min-h-[34px] rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                  active
                                    ? "border-primary bg-primary/15 text-primary"
                                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Subjects Picker */}
                      {subjects.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-fg">Subjects</span>
                            <span className="text-[11px] text-muted">
                              {sec.subjectIds.length === 0
                                ? "All Subjects"
                                : `${sec.subjectIds.length} selected`}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {subjects.map((sub) => {
                              const sid = String(sub._id);
                              const active = sec.subjectIds.includes(sid);
                              return (
                                <button
                                  key={sid}
                                  type="button"
                                  onClick={() => toggleSubject(sec.localId, sid)}
                                  className={`min-h-[36px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                                    active
                                      ? "border-primary bg-primary text-white shadow-2xs"
                                      : "border-line-strong bg-surface text-fg hover:border-primary/50"
                                  }`}
                                >
                                  {sub.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Chapters / Syllabus Picker */}
                      {chapters.length > 0 && (
                        <div className="space-y-2 rounded-xl border border-line bg-surface p-2.5 sm:p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-fg">
                                Syllabus Chapters
                              </span>
                              {sec.chapterIds.length === 0 ? (
                                <Badge tone="success">All Active Chapters</Badge>
                              ) : (
                                <Badge tone="primary">
                                  {sec.chapterIds.length} Selected
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {visibleChapters.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSection(sec.localId, (curr) => {
                                      const merged = new Set([
                                        ...curr.chapterIds,
                                        ...visibleChapters.map((c) => String(c._id)),
                                      ]);
                                      return { ...curr, chapterIds: [...merged] };
                                    })
                                  }
                                  className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-fg hover:bg-surface-2"
                                >
                                  Select Visible
                                </button>
                              )}
                              {sec.chapterIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSection(sec.localId, { chapterIds: [] })
                                  }
                                  className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-muted hover:bg-surface-2 hover:text-fg"
                                >
                                  Use All Chapters
                                </button>
                              )}
                            </div>
                          </div>

                          <Input
                            type="search"
                            value={chapterSearchBySec[sec.localId] || ""}
                            onChange={(e) =>
                              setChapterSearchBySec((prev) => ({
                                ...prev,
                                [sec.localId]: e.target.value,
                              }))
                            }
                            placeholder="Search chapters to include..."
                          />

                          {visibleChapters.length === 0 ? (
                            <p className="py-2 text-center text-xs text-muted">
                              No matching chapters found.
                            </p>
                          ) : (
                            <div className="grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
                              {visibleChapters.map((ch) => {
                                const cid = String(ch._id);
                                const checked = sec.chapterIds.includes(cid);
                                const subObj = subjectMap.get(extractId(ch.subjectId));
                                return (
                                  <label
                                    key={cid}
                                    className={`flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition-colors ${
                                      checked
                                        ? "border-primary/50 bg-primary/10 text-fg font-semibold"
                                        : "border-line bg-surface-2/40 text-fg hover:border-line-strong"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleChapter(sec.localId, cid)}
                                      className="h-4 w-4 shrink-0 accent-primary"
                                    />
                                    <span className="min-w-0 flex-1 truncate">{ch.title}</span>
                                    {subObj && sec.subjectIds.length !== 1 && (
                                      <span className="shrink-0 rounded-md bg-surface px-1.5 py-0.5 text-[10px] font-bold text-muted">
                                        {subObj.code || subObj.name}
                                      </span>
                                    )}
                                  </label>
                                );
                              })}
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
        </div>
      </form>
    </Sheet>
  );
}
