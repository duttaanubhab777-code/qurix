import { useState, useEffect, useMemo } from "react";
import Sheet from "./Sheet.jsx";
import PopupSelect from "./PopupSelect.jsx";
import { ALL_CLASS_LEVEL_OPTIONS } from "../../constants/personas.js";
import { curriculumApi } from "../../services/curriculum.api.js";
import { useT } from "../../i18n/useT.js";
import { EditIcon } from "./Icons.jsx";

let cachedCatalogPromise = null;
const loadStudentCatalogOnce = () => {
  if (!cachedCatalogPromise) {
    cachedCatalogPromise = curriculumApi
      .getStudentCatalog()
      .then((res) => res?.data || { boards: [], classes: [], sessions: [], publishedVersions: [] })
      .catch(() => {
        cachedCatalogPromise = null;
        return { boards: [], classes: [], sessions: [], publishedVersions: [] };
      });
  }
  return cachedCatalogPromise;
};

const extractId = (val) => (val && typeof val === "object" ? String(val._id || val.id || "") : String(val || ""));

/**
 * Reusable compact preference chip bar ("Class 12 · WBCHSE (2026-27) · JEE Main · EN  Edit Change").
 * Opens a responsive Sheet (bottom sheet on phone, modal on desktop) allowing
 * either session-only override or saving as persistent profile default.
 */
export default function PreferenceBar({
  classLevels = [],
  curriculumProfile = null,
  boardLabel = "",
  sessionLabel = "",
  examId = "",
  examName = "",
  language = "EN",
  exams = [],
  onApplySession,
  onSaveDefault,
  allowBothLanguage = false,
  className = "",
}) {
  const { t } = useT("EN");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [catalog, setCatalog] = useState({
    boards: [],
    classes: [],
    sessions: [],
    publishedVersions: [],
  });

  const [draftClasses, setDraftClasses] = useState(classLevels);
  const [draftBoardId, setDraftBoardId] = useState(extractId(curriculumProfile?.boardId));
  const [draftVersionId, setDraftVersionId] = useState(extractId(curriculumProfile?.curriculumVersionId));
  const [draftExamId, setDraftExamId] = useState(examId);
  const [draftLang, setDraftLang] = useState(language);

  useEffect(() => {
    if (open) {
      setDraftClasses(classLevels);
      setDraftBoardId(extractId(curriculumProfile?.boardId));
      setDraftVersionId(extractId(curriculumProfile?.curriculumVersionId));
      setDraftExamId(examId);
      setDraftLang(language);

      let active = true;
      loadStudentCatalogOnce().then((data) => {
        if (active && data) setCatalog(data);
      });
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [open, classLevels, curriculumProfile, examId, language]);

  const matchingVersions = useMemo(() => {
    const versions = catalog.publishedVersions || [];
    return versions.filter((v) => {
      const vBoardId = extractId(v.boardId);
      const vClassCode = String(v.classId?.code || "");
      const boardOk = !draftBoardId || vBoardId === draftBoardId;
      const classOk =
        draftClasses.length === 0 ||
        !vClassCode ||
        draftClasses.includes(vClassCode);
      return boardOk && classOk;
    });
  }, [catalog.publishedVersions, draftBoardId, draftClasses]);

  // Keep draftVersionId valid when board or class changes inside the sheet
  useEffect(() => {
    if (!open || !draftBoardId) {
      if (open && !draftBoardId && draftVersionId) setDraftVersionId("");
      return;
    }
    const stillValid = matchingVersions.some((v) => String(v._id || v.id) === draftVersionId);
    if (!stillValid) {
      setDraftVersionId(matchingVersions[0] ? String(matchingVersions[0]._id || matchingVersions[0].id) : "");
    }
  }, [open, draftBoardId, matchingVersions, draftVersionId]);

  const resolvedClassLabel =
    classLevels.includes("11") && classLevels.includes("12")
      ? t("pref.bothClasses")
      : classLevels.length === 1
        ? `${t("pref.class")} ${classLevels[0]}`
        : classLevels.length > 1
          ? `Class ${classLevels.join(", ")}`
          : t("bank.allClasses");

  const resolvedBoardLabel =
    boardLabel ||
    curriculumProfile?.board?.shortName ||
    curriculumProfile?.board?.code ||
    curriculumProfile?.boardId?.shortName ||
    curriculumProfile?.boardId?.code ||
    "";

  const resolvedSessionLabel =
    sessionLabel ||
    curriculumProfile?.academicSession?.name ||
    curriculumProfile?.academicSessionId?.name ||
    "";

  const resolvedExamName =
    examName ||
    exams.find((e) => String(e._id || e.id) === String(examId))?.name ||
    "All Exams";

  const langLabel =
    language === "ALL" ? "EN + বাংলা" : language === "BN" ? "বাংলা" : "EN";

  const buildCurriculumPayload = () => {
    const selectedVersion = (catalog.publishedVersions || []).find(
      (v) => String(v._id || v.id) === draftVersionId
    );
    const matchedClass =
      draftClasses.length === 1
        ? (catalog.classes || []).find((c) => String(c.code) === String(draftClasses[0]))
        : null;
    const defaultSession =
      (catalog.sessions || []).find((s) => s.isDefault) || catalog.sessions?.[0] || null;

    return {
      boardId: draftBoardId || null,
      classId: extractId(selectedVersion?.classId) || extractId(matchedClass?._id) || null,
      academicSessionId:
        extractId(selectedVersion?.academicSessionId) || extractId(defaultSession?._id) || null,
      curriculumVersionId: draftVersionId || null,
    };
  };

  const handleApplySession = () => {
    const curriculumPatch = buildCurriculumPayload();
    onApplySession?.({
      classLevels: draftClasses,
      examId: draftExamId,
      language: draftLang,
      curriculumProfile: curriculumPatch,
      boardId: curriculumPatch.boardId || "",
      curriculumVersionId: curriculumPatch.curriculumVersionId || "",
    });
    setOpen(false);
  };

  const handleSaveAsDefault = async () => {
    setSaving(true);
    try {
      const curriculumPatch = buildCurriculumPayload();
      const payload = {
        classLevels: draftClasses,
        ...(draftExamId ? { targetExamIds: [draftExamId] } : {}),
        ...(draftLang === "EN" || draftLang === "BN"
          ? { preferences: { language: draftLang } }
          : {}),
        ...(catalog.boards.length > 0 || curriculumProfile
          ? { curriculumProfile: curriculumPatch }
          : {}),
      };
      if (onSaveDefault) {
        await onSaveDefault(payload, {
          classLevels: draftClasses,
          examId: draftExamId,
          language: draftLang,
          curriculumProfile: curriculumPatch,
        });
      }
      onApplySession?.({
        classLevels: draftClasses,
        examId: draftExamId,
        language: draftLang,
        curriculumProfile: curriculumPatch,
        boardId: curriculumPatch.boardId || "",
        curriculumVersionId: curriculumPatch.curriculumVersionId || "",
      });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className={`flex flex-wrap items-center gap-2 rounded-[18px] border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs shadow-[var(--shadow-pill)] ${className}`}
        data-testid="preference-bar"
      >
        <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-[var(--fg)]">
          <span className="rounded-lg bg-[var(--primary-soft)] px-2 py-0.5 text-[var(--primary)]">
            {resolvedClassLabel}
          </span>
          {resolvedBoardLabel && (
            <>
              <span aria-hidden="true" className="text-[var(--fg-subtle)]">·</span>
              <span className="rounded-lg bg-[var(--surface-2)] px-2 py-0.5 font-bold text-[var(--fg)]">
                {resolvedBoardLabel}{resolvedSessionLabel ? ` (${resolvedSessionLabel})` : ""}
              </span>
            </>
          )}
          <span aria-hidden="true" className="text-[var(--fg-subtle)]">·</span>
          <span className="max-w-[150px] truncate">{resolvedExamName}</span>
          <span aria-hidden="true" className="text-[var(--fg-subtle)]">·</span>
          <span className="rounded-lg bg-[var(--surface-2)] px-2 py-0.5 font-bold">
            {langLabel}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-full border-[1.25px] border-[var(--border)] bg-[var(--pastel-butter)] px-3 py-1 text-xs font-bold text-[var(--fg)] transition hover:brightness-95 active:scale-[0.97]"
        >
          <EditIcon className="h-3.5 w-3.5" />
          <span>{t("pref.change")}</span>
        </button>
      </div>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t("pref.change")}
        subtitle="Switch for this session or save as your profile default"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleApplySession}
              className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-bold text-[var(--fg)] hover:bg-[var(--surface-2)] active:scale-[0.97]"
            >
              {t("pref.sessionOnly")}
            </button>
            {onSaveDefault && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveAsDefault}
                className="min-h-[44px] rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-bold text-[var(--primary-fg)] hover:opacity-95 active:scale-[0.97] disabled:opacity-50"
              >
                {saving ? "Saving…" : t("pref.saveDefault")}
              </button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--fg-muted)]">
              {t("pref.class")}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ALL_CLASS_LEVEL_OPTIONS.map((opt) => {
                const active =
                  opt.classLevels.length === draftClasses.length &&
                  opt.classLevels.every((c) => draftClasses.includes(c));
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraftClasses(opt.classLevels)}
                    className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-xs font-bold transition active:scale-[0.97] ${
                      active
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {catalog.boards.length > 0 && (
            <PopupSelect
              label="Board"
              value={draftBoardId}
              onChange={setDraftBoardId}
              options={[
                { value: "", label: "No Board / Competitive Only" },
                ...catalog.boards.map((b) => ({
                  value: String(b._id || b.id),
                  label: b.shortName ? `${b.shortName} — ${b.name}` : b.name,
                  sublabel: [b.code, b.state || b.boardType].filter(Boolean).join(" • ") || undefined,
                })),
              ]}
              placeholder="Select Education Board"
              searchable
            />
          )}

          {draftBoardId && matchingVersions.length > 0 && (
            <PopupSelect
              label="Curriculum Version & Session"
              value={draftVersionId}
              onChange={setDraftVersionId}
              options={matchingVersions.map((v) => ({
                value: String(v._id || v.id),
                label: v.versionLabel || `v${v.version}`,
                sublabel: [
                  v.boardId?.code,
                  v.classId?.name,
                  v.academicSessionId?.name,
                ]
                  .filter(Boolean)
                  .join(" • "),
              }))}
              placeholder="Select Curriculum Version"
              searchable
            />
          )}

          {exams.length > 0 && (
            <PopupSelect
              label={t("pref.exam")}
              value={draftExamId}
              onChange={setDraftExamId}
              options={[
                { value: "", label: "All Exams" },
                ...exams.map((ex) => ({
                  value: String(ex._id || ex.id),
                  label: ex.name,
                  sublabel: [ex.code, ex.category].filter(Boolean).join(" • ") || undefined,
                })),
              ]}
              placeholder="All Exams"
              searchable
            />
          )}

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--fg-muted)]">
              {t("pref.language")}
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { id: "EN", label: "English" },
                { id: "BN", label: "বাংলা" },
                ...(allowBothLanguage ? [{ id: "ALL", label: t("pref.langBoth") }] : []),
              ].map((l) => {
                const active = draftLang === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setDraftLang(l.id)}
                    className={`min-h-[44px] flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-[0.97] ${
                      active
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                    }`}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Sheet>
    </>
  );
}
