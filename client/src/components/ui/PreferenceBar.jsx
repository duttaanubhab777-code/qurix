import { useState, useEffect } from "react";
import Sheet from "./Sheet.jsx";
import { CLASS_LEVEL_OPTIONS } from "../../constants/personas.js";
import { useT } from "../../i18n/useT.js";

/**
 * Reusable compact preference chip bar ("Class 12 · JEE Main · EN  ✎ Change").
 * Opens a responsive Sheet (bottom sheet on phone, modal on desktop) allowing
 * either session-only override or saving as persistent profile default.
 */
export default function PreferenceBar({
  classLevels = [],
  examId = "",
  examName = "",
  language = "EN",
  exams = [],
  onApplySession,
  onSaveDefault,
  allowBothLanguage = false,
  className = "",
}) {
  const { t } = useT(language === "ALL" ? "EN" : language);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [draftClasses, setDraftClasses] = useState(classLevels);
  const [draftExamId, setDraftExamId] = useState(examId);
  const [draftLang, setDraftLang] = useState(language);

  useEffect(() => {
    if (open) {
      setDraftClasses(classLevels);
      setDraftExamId(examId);
      setDraftLang(language);
    }
  }, [open, classLevels, examId, language]);

  const classLabel =
    draftClasses.length >= 2 || (classLevels.includes("11") && classLevels.includes("12"))
      ? t("pref.bothClasses")
      : classLevels.length === 1
        ? `${t("pref.class")} ${classLevels[0]}`
        : t("bank.allClasses");

  const resolvedExamName =
    examName ||
    exams.find((e) => String(e._id || e.id) === String(examId))?.name ||
    "All Exams";

  const langLabel =
    language === "ALL" ? "EN + বাংলা" : language === "BN" ? "বাংলা" : "EN";

  const handleApplySession = () => {
    onApplySession?.({
      classLevels: draftClasses,
      examId: draftExamId,
      language: draftLang,
    });
    setOpen(false);
  };

  const handleSaveAsDefault = async () => {
    setSaving(true);
    try {
      const payload = {
        classLevels: draftClasses,
        ...(draftExamId ? { targetExamIds: [draftExamId] } : {}),
        ...(draftLang === "EN" || draftLang === "BN"
          ? { preferences: { language: draftLang } }
          : {}),
      };
      if (onSaveDefault) {
        await onSaveDefault(payload, {
          classLevels: draftClasses,
          examId: draftExamId,
          language: draftLang,
        });
      }
      onApplySession?.({
        classLevels: draftClasses,
        examId: draftExamId,
        language: draftLang,
      });
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className={`flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs shadow-xs ${className}`}
        data-testid="preference-bar"
      >
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--fg)]">
          <span className="rounded-lg bg-[var(--primary-soft)] px-2 py-0.5 text-[var(--primary)]">
            {classLabel}
          </span>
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
          className="ml-auto inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-bold text-[var(--primary)] transition hover:bg-[var(--primary-soft)] active:scale-[0.97]"
        >
          <span aria-hidden="true">✎</span>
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
            <div className="grid grid-cols-3 gap-2">
              {CLASS_LEVEL_OPTIONS.map((opt) => {
                const active =
                  opt.classLevels.length === draftClasses.length &&
                  opt.classLevels.every((c) => draftClasses.includes(c));
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraftClasses(opt.classLevels)}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-[0.97] ${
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

          {exams.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--fg-muted)]">
                {t("pref.exam")}
              </p>
              <div className="flex flex-wrap gap-2">
                {exams.map((ex) => {
                  const id = String(ex._id || ex.id);
                  const active = String(draftExamId) === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDraftExamId(id)}
                      className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition active:scale-[0.97] ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                      }`}
                    >
                      {ex.name}
                    </button>
                  );
                })}
              </div>
            </div>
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
