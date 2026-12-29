import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { catalogueApi } from "../../services/catalogue.api.js";
import { curriculumApi } from "../../services/curriculum.api.js";
import {
  extractId,
  getEligibleBoardsForClasses,
  resolveSmartBoardOnClassChange,
  inferBoardAndClassFromExam,
} from "../../utils/curriculumIntelligence.js";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import { useStudentProfile } from "../../hooks/useStudentProfile.js";
import { EXAM_PROFILES } from "../Admin/questionProfiles.js";
import {
  ALL_CLASS_LEVEL_OPTIONS,
  CLASS_LEVEL_OPTIONS,
  PERSONA_CONFIGS,
  derivePersona,
} from "../../constants/personas.js";
import { useT } from "../../i18n/useT.js";
import { SparklesIcon, BookOpenIcon, TrophyIcon, CheckIcon } from "../../components/ui/Icons.jsx";

const SAMPLE_QUESTIONS = {
  EN: {
    tag: "Physics · Class 12",
    text: "Two point charges +q and -q are separated by distance 2a. The electric field at the midpoint is:",
    opts: ["Zero", "k·2q / a² toward -q", "k·q / a² toward +q", "k·4q / a²"],
  },
  BN: {
    tag: "পদার্থবিজ্ঞান · ক্লাস ১২",
    text: "দুটি বিন্দু আধান +q এবং -q পরস্পর 2a দূরত্বে থাকলে মধ্যবিন্দুতে তড়িৎ ক্ষেত্রের প্রাবল্য হবে:",
    opts: ["শূন্য", "k·2q / a² (-q এর দিকে)", "k·q / a² (+q এর দিকে)", "k·4q / a²"],
  },
};

const GROUP_META = [
  { key: "COMPETITIVE", label: "Competitive Entrance", icon: SparklesIcon },
  { key: "BOARD", label: "Board Examinations", icon: BookOpenIcon },
  { key: "OTHER", label: "Fun & Trivia Arena", icon: TrophyIcon },
];

export default function OnboardingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const profile = useStudentProfile();

  const [step, setStep] = useState(1);
  const [exams, setExams] = useState([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [selectedExamIds, setSelectedExamIds] = useState([]);
  const [selectedClassOption, setSelectedClassOption] = useState("12");
  const [curriculumCatalog, setCurriculumCatalog] = useState({
    boards: [],
    classes: [],
    sessions: [],
    publishedVersions: [],
  });
  const [selectedBoardId, setSelectedBoardId] = useState("");
  const [classHint, setClassHint] = useState("");
  const [selectedLang, setSelectedLang] = useState(profile.language || "EN");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const stepHeadingRef = useRef(null);

  const uiLang = selectedLang === "BN" ? "BN" : "EN";
  const { t } = useT(uiLang);

  useEffect(() => {
    let active = true;
    catalogueApi
      .listExams({ active: true, limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = res?.data?.exams || res?.data?.items || [];
        setExams(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingExams(false);
      });
    curriculumApi
      .getStudentCatalog()
      .then((res) => {
        if (!active || !res?.data) return;
        setCurriculumCatalog({
          boards: res.data.boards || [],
          classes: res.data.classes || [],
          sessions: res.data.sessions || [],
          publishedVersions: res.data.publishedVersions || [],
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    stepHeadingRef.current?.focus?.();
  }, [step]);

  const selectedExams = useMemo(
    () => exams.filter((e) => selectedExamIds.includes(String(e._id || e.id))),
    [exams, selectedExamIds]
  );

  // Auto-preselect Class and Board when a Board exam is selected
  useEffect(() => {
    const boardMatches = selectedExams
      .map((ex) => inferBoardAndClassFromExam(ex, curriculumCatalog.boards))
      .filter(Boolean);
    if (boardMatches.length === 1) {
      const m = boardMatches[0];
      if (m.classLevels?.[0]) {
        setSelectedClassOption(m.classLevels[0]);
      }
      if (m.boardId) {
        setSelectedBoardId(m.boardId);
      }
      setClassHint("Auto-matched your Board & Class from your selected Board exam.");
    } else if (boardMatches.length === 0) {
      setClassHint("");
    }
  }, [selectedExams, curriculumCatalog.boards]);

  const previewPersona = useMemo(() => derivePersona(selectedExams), [selectedExams]);
  const previewConfig = PERSONA_CONFIGS[previewPersona] || PERSONA_CONFIGS.JEE;

  const groupedExams = useMemo(() => {
    const map = { COMPETITIVE: [], BOARD: [], OTHER: [] };
    for (const ex of exams) {
      const cat = map[ex.category] ? ex.category : "OTHER";
      map[cat].push(ex);
    }
    return GROUP_META.map((g) => ({ ...g, items: map[g.key] })).filter(
      (g) => g.items.length > 0
    );
  }, [exams]);

  const toggleExam = (id) => {
    setError("");
    setSelectedExamIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const chosenClassObj =
    ALL_CLASS_LEVEL_OPTIONS.find((c) => c.id === selectedClassOption) ||
    CLASS_LEVEL_OPTIONS[1];

  const eligibleBoards = useMemo(
    () =>
      getEligibleBoardsForClasses(
        curriculumCatalog.boards,
        chosenClassObj?.classLevels || [],
        curriculumCatalog.publishedVersions
      ),
    [curriculumCatalog.boards, chosenClassObj, curriculumCatalog.publishedVersions]
  );

  const handleSelectClassOption = (optId) => {
    setSelectedClassOption(optId);
    const nextObj =
      ALL_CLASS_LEVEL_OPTIONS.find((c) => c.id === optId) || CLASS_LEVEL_OPTIONS[1];
    setSelectedBoardId((prev) =>
      resolveSmartBoardOnClassChange(
        prev,
        nextObj.classLevels,
        curriculumCatalog.boards,
        curriculumCatalog.publishedVersions
      )
    );
  };

  const matchedCurriculumVersion = useMemo(() => {
    if (!selectedBoardId || !chosenClassObj) return null;
    const primaryCode = chosenClassObj.classLevels?.[chosenClassObj.classLevels.length - 1];
    return (
      curriculumCatalog.publishedVersions.find(
        (v) =>
          String(v.boardId?._id || v.boardId) === String(selectedBoardId) &&
          String(v.classId?.code || "") === String(primaryCode)
      ) || null
    );
  }, [selectedBoardId, chosenClassObj, curriculumCatalog.publishedVersions]);

  const handleNext = useCallback(() => {
    setError("");
    if (step === 1 && selectedExamIds.length === 0) {
      setError(t("onboarding.pickAtLeastOne"));
      return;
    }
    if (step < 4) setStep((s) => s + 1);
  }, [step, selectedExamIds.length, t]);

  const handleBack = useCallback(() => {
    setError("");
    if (step > 1) setStep((s) => s - 1);
  }, [step]);

  const handleFinish = useCallback(async () => {
    if (selectedExamIds.length === 0) {
      setError(t("onboarding.pickAtLeastOne"));
      setStep(1);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const matchedClassDoc = curriculumCatalog.classes.find(
        (c) => String(c.code) === String(chosenClassObj.classLevels?.[chosenClassObj.classLevels.length - 1])
      );
      const defaultSessionDoc =
        curriculumCatalog.sessions.find((s) => s.isDefault) || curriculumCatalog.sessions[0] || null;
      await profile.setPreferences({
        targetExamIds: selectedExamIds,
        classLevels: chosenClassObj.classLevels,
        ...(selectedBoardId
          ? {
              curriculumProfile: {
                boardId: extractId(matchedCurriculumVersion?.boardId) || selectedBoardId,
                classId: extractId(matchedCurriculumVersion?.classId) || matchedClassDoc?._id || null,
                academicSessionId:
                  extractId(matchedCurriculumVersion?.academicSessionId) ||
                  defaultSessionDoc?._id ||
                  null,
                curriculumVersionId: matchedCurriculumVersion?._id || null,
              },
            }
          : {}),
        preferences: { language: uiLang },
        onboarding: { complete: true },
      });
      const dest = location.state?.from?.pathname || "/dashboard";
      navigate(dest === "/welcome" ? "/dashboard" : dest, { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || "Could not save onboarding choices.");
    } finally {
      setSaving(false);
    }
  }, [
    selectedExamIds,
    chosenClassObj.classLevels,
    selectedBoardId,
    matchedCurriculumVersion,
    curriculumCatalog.classes,
    curriculumCatalog.sessions,
    uiLang,
    profile,
    location.state,
    navigate,
    t,
  ]);

  // Keyboard shortcuts: Enter = next/finish, Escape = back
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
      if (e.key === "Escape" && step > 1) {
        e.preventDefault();
        handleBack();
      } else if (e.key === "Enter" && !e.shiftKey) {
        if (document.activeElement?.tagName === "BUTTON") return;
        e.preventDefault();
        if (step < 4) handleNext();
        else handleFinish();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [step, handleBack, handleNext, handleFinish]);

  const sample = SAMPLE_QUESTIONS[uiLang] || SAMPLE_QUESTIONS.EN;
  const stepTitles = [
    t("onboarding.stepExam"),
    t("onboarding.stepClass"),
    t("onboarding.stepLang"),
    t("onboarding.stepConfirm"),
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 pb-40 pt-6 lg:pb-12 lg:pt-10">
      {/* Progress Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--fg-muted)]">
          <span>{t("onboarding.title")}</span>
          <span>Step {step} / 4</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          <div
            className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>
      </div>

      {/* Live region for screen readers */}
      <div aria-live="polite" className="sr-only">
        Step {step} of 4: {stepTitles[step - 1]}
      </div>

      <h1
        ref={stepHeadingRef}
        tabIndex={-1}
        className="mb-5 text-2xl font-extrabold tracking-tight text-[var(--fg)] outline-none sm:text-3xl"
      >
        {stepTitles[step - 1]}
      </h1>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-[var(--danger)] bg-[var(--danger-soft)] px-4 py-3 text-xs font-semibold text-[var(--danger)]"
        >
          {error}
        </div>
      )}

      {/* STEP 1: Target Exam(s) */}
      {step === 1 && (
        <div className="space-y-6">
          {loadingExams ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-[var(--surface-2)]" />
              ))}
            </div>
          ) : (
            groupedExams.map((group) => {
              const GroupIcon = group.icon;
              return (
              <section key={group.key} className="space-y-2.5">
                <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--fg-muted)]">
                  <span
                    aria-hidden="true"
                    className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--pastel-butter)] text-[var(--fg)]"
                  >
                    <GroupIcon className="h-3.5 w-3.5" />
                  </span>
                  <span>{group.label}</span>
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {group.items.map((ex) => {
                    const id = String(ex._id || ex.id);
                    const active = selectedExamIds.includes(id);
                    const profileInfo = EXAM_PROFILES?.[ex.code];
                    const tagline =
                      profileInfo?.shortDesc ||
                      ex.description ||
                      `${ex.category} preparation`;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleExam(id)}
                        className={`flex min-h-[76px] flex-col items-start justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                          active
                            ? "border-[var(--primary)] bg-[var(--primary-soft)] shadow-sm ring-2 ring-[var(--primary)]/20"
                            : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-[var(--fg)]">
                            {ex.name}
                          </span>
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
                              active
                                ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                                : "border border-[var(--border-strong)]"
                            }`}
                          >
                            {active ? <CheckIcon className="h-3 w-3" /> : null}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-[var(--fg-muted)]">
                          {tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
              );
            })
          )}
        </div>
      )}

      {/* STEP 2: Class */}
      {step === 2 && (
        <div className="space-y-4">
          {classHint && (
            <p className="rounded-xl bg-[var(--primary-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--primary)]">
              {classHint}
            </p>
          )}
          {curriculumCatalog.boards.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2">
              <PopupSelect
                label="Education Board (Optional — for School/Board syllabus)"
                value={selectedBoardId}
                onChange={setSelectedBoardId}
                options={[
                  { value: "", label: "No specific board (Competitive / General)" },
                  ...eligibleBoards.map((b) => ({
                    value: b._id,
                    label: `${b.shortName || b.code} — ${b.name}`,
                    sublabel: b.state ? `${b.boardType} · ${b.state}` : b.boardType,
                  })),
                ]}
                placeholder="Select your board (optional)..."
                searchable
              />
              {matchedCurriculumVersion && (
                <p className="text-xs font-semibold text-[var(--primary)]">
                  Active syllabus matched: {matchedCurriculumVersion.versionLabel}
                </p>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ALL_CLASS_LEVEL_OPTIONS.map((opt) => {
              const active = selectedClassOption === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectClassOption(opt.id)}
                  className={`flex min-h-[112px] flex-col justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] ring-2 ring-[var(--primary)]/20"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span className="text-lg font-extrabold text-[var(--fg)]">
                    {uiLang === "BN" ? opt.labelBn : opt.label}
                  </span>
                  <span className="text-xs text-[var(--fg-muted)]">{opt.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 3: Language + Live Preview */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { id: "EN", title: "English", sub: "English UI & questions" },
              { id: "BN", title: "বাংলা", sub: "বাংলা ইন্টারফেস ও প্রশ্ন" },
              { id: "BOTH", title: "Both (EN + বাংলা)", sub: "English UI + bilingual questions" },
            ].map((lang) => {
              const active = selectedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedLang(lang.id)}
                  className={`flex min-h-[84px] flex-col justify-between rounded-2xl border p-4 text-left transition active:scale-[0.98] ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] ring-2 ring-[var(--primary)]/20"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span className="text-base font-extrabold text-[var(--fg)]">
                    {lang.title}
                  </span>
                  <span className="text-xs text-[var(--fg-muted)]">{lang.sub}</span>
                </button>
              );
            })}
          </div>

          {/* Live sample question preview */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
            <div className="mb-2 flex items-center justify-between">
              <span className="rounded-lg bg-[var(--primary-soft)] px-2.5 py-0.5 text-xs font-bold text-[var(--primary)]">
                {sample.tag}
              </span>
              <span className="text-[11px] font-semibold text-[var(--fg-subtle)]">
                Live Preview
              </span>
            </div>
            <p className="text-sm font-semibold text-[var(--fg)]">{sample.text}</p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sample.opts.map((opt, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--fg)]"
                >
                  <strong className="mr-1.5">{String.fromCharCode(65 + idx)}.</strong>
                  {opt}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: Confirm + Persona Preview */}
      {step === 4 && (
        <div className="space-y-5">
          <div
            className="rounded-3xl border-[1.5px] border-line p-6 text-[var(--cta-fg)] shadow-[var(--shadow-1)]"
            style={{ background: "var(--grad-brand)" }}
          >
            <p className="text-xs font-bold uppercase tracking-wider opacity-90">
              {previewConfig.id} Mode
            </p>
            <h2 className="mt-1 text-2xl font-extrabold">
              {previewConfig.heroTitle[uiLang] || previewConfig.heroTitle.EN}
            </h2>
            <p className="mt-1.5 text-sm opacity-95">
              {previewConfig.heroSubtitle[uiLang] || previewConfig.heroSubtitle.EN}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <span className="rounded-xl bg-[var(--primary-soft)] px-3 py-1 text-xs font-bold text-[var(--primary)]">
                {uiLang === "BN" ? chosenClassObj.labelBn : chosenClassObj.label}
              </span>
              <span className="rounded-xl bg-[var(--surface-2)] px-3 py-1 text-xs font-bold text-[var(--fg)]">
                {selectedLang === "BN"
                  ? "বাংলা"
                  : selectedLang === "BOTH"
                    ? "EN + বাংলা"
                    : "English"}
              </span>
              {selectedExams.map((ex) => (
                <span
                  key={ex._id || ex.id}
                  className="rounded-xl border border-[var(--border)] px-3 py-1 text-xs font-semibold text-[var(--fg)]"
                >
                  {ex.name}
                </span>
              ))}
            </div>
            <p className="text-xs text-[var(--fg-muted)]">
              You can change your class, target exam, or language anytime from the top bar or your Profile.
            </p>
          </div>
        </div>
      )}

      {/* Sticky Bottom CTA above mobile nav bar / Inline footer on desktop */}
      <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom,0px))] z-40 border-t-[1.5px] border-line bg-surface/95 px-4 py-3 backdrop-blur-md lg:static lg:mt-8 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              className="min-h-[44px] rounded-full border-[1.5px] border-line bg-surface px-5 py-2.5 text-sm font-bold text-fg shadow-[var(--shadow-pill)] hover:bg-surface-2 active:scale-[0.97]"
            >
              {t("onboarding.back")}
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] rounded-full border-[1.5px] border-line bg-[var(--cta)] px-6 py-2.5 text-sm font-extrabold text-[var(--cta-fg)] shadow-[var(--shadow-pill)] hover:bg-[var(--cta-hover)] active:scale-[0.97]"
            >
              {t("onboarding.next")}
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="min-h-[44px] rounded-full border-[1.5px] border-line bg-[var(--cta)] px-7 py-2.5 text-sm font-extrabold text-[var(--cta-fg)] shadow-[var(--shadow-pill)] hover:bg-[var(--cta-hover)] active:scale-[0.97] disabled:opacity-50"
            >
              {saving ? "Setting up…" : t("onboarding.start")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
