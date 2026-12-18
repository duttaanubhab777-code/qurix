import { useEffect, useMemo, useState } from "react";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { funArenaApi } from "../../services/funArena.api.js";
import { Chip, Field, inputCls, labelCls } from "./StudioParts.jsx";
import { FUN_CATEGORIES } from "./questionProfiles.js";
import { normalizeSlug } from "./questionForm.js";

/**
 * Step 1: Adaptive Syllabus (Class -> Subject -> Chapter -> Topic) or Fun Arena -> Spotlight picker.
 */
export default function SyllabusSection({
  domain,
  profile,
  classLevels,
  setClassLevels,
  categorySlug,
  setCategorySlug,
  subjectId,
  setSubjectId,
  chapterId,
  setChapterId,
  topicSlug,
  setTopicSlug,
  subjectOptions,
  chapterOptions,
  topicOptions,
  chapters,
  activeChapter,
  catalogueState,
  chaptersState,
  subjectsFiltered,
  chaptersFiltered,
  showAllSyllabus,
  setShowAllSyllabus,
  onRetryCatalogue,
  onRetryChapters,
  onOpenSubjectModal,
  onOpenChapterModal,
  onOpenTopicModal,
}) {
  const [arenas, setArenas] = useState([]);

  useEffect(() => {
    if (domain !== "NON_ACADEMIC") return;
    funArenaApi
      .list({ activeOnly: false })
      .then((res) => setArenas(res?.data?.items || res?.data?.arenas || []))
      .catch(() => {});
  }, [domain]);

  const activeArena = useMemo(
    () => arenas.find((a) => a.slug === categorySlug) || null,
    [arenas, categorySlug]
  );

  const arenaOptions = useMemo(() => {
    if (arenas.length > 0) {
      return arenas.map((a) => ({
        value: a.slug,
        label: a.name,
        sublabel: `${a.questionCount ?? 0} Qs`,
      }));
    }
    return FUN_CATEGORIES.map((c) => ({ value: c.value, label: c.label }));
  }, [arenas]);

  const spotlightOptions = useMemo(() => {
    const base = [{ value: "", label: "Unsorted (no spotlight)" }];
    if (!activeArena?.spotlights?.length) return base;
    return [
      ...base,
      ...activeArena.spotlights.map((s) => ({
        value: s.slug,
        label: s.title || s.name,
        sublabel: s.year ? `${s.year}` : undefined,
      })),
    ];
  }, [activeArena]);

  if (domain === "NON_ACADEMIC") {
    const knownArena = arenaOptions.some((a) => a.value === categorySlug);
    const knownSpotlight = !topicSlug || spotlightOptions.some((s) => s.value === topicSlug);
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <PopupSelect
            label="Fun Arena"
            value={knownArena ? categorySlug : ""}
            onChange={(val) => {
              setCategorySlug(val);
              setTopicSlug("");
            }}
            options={arenaOptions}
            placeholder="Select Fun Arena"
            searchable
          />
          <PopupSelect
            label="Spotlight (Movie / Sub-topic — Optional)"
            value={knownSpotlight ? topicSlug : ""}
            onChange={setTopicSlug}
            options={spotlightOptions}
            placeholder="Unsorted (no spotlight)"
            searchable
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Or type a custom Arena slug"
            hint="Letters, numbers and dashes only — e.g. cricket-trivia"
          >
            <input
              type="text"
              value={!knownArena ? categorySlug : ""}
              onChange={(e) => setCategorySlug(normalizeSlug(e.target.value))}
              placeholder="cricket-trivia"
              className={inputCls}
            />
          </Field>
          <Field
            label="Or type a custom Spotlight slug"
            hint="e.g. avengers-endgame, naruto, ipl-2025"
          >
            <input
              type="text"
              value={!knownSpotlight ? topicSlug : ""}
              onChange={(e) => setTopicSlug(normalizeSlug(e.target.value))}
              placeholder="avengers-endgame"
              className={inputCls}
            />
          </Field>
        </div>
      </div>
    );
  }

  const toggleClassLevel = (cls) => {
    if (!setClassLevels) return;
    setClassLevels((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      if (list.includes(cls)) {
        return list.length > 1 ? list.filter((c) => c !== cls) : list;
      }
      return [...list, cls].sort();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {profile.term && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-sky-100 px-3 py-1 text-sky-800">
              {profile.label} • Class {profile.classLevels[0]}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
              Showing {profile.term.replace("_", " ")} chapters
            </span>
          </div>
        )}
        {setClassLevels && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={labelCls + " mr-1 !mb-0"}>Class:</span>
            {["11", "12"].map((cls) => (
              <Chip
                key={cls}
                active={Array.isArray(classLevels) && classLevels.includes(cls)}
                onClick={() => toggleClassLevel(cls)}
              >
                Class {cls}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {/* Subject */}
        <div className="min-w-0">
          <PopupSelect
            label="Subject"
            value={subjectId}
            onChange={(val) => {
              setSubjectId(val);
              setChapterId("");
              setTopicSlug("");
            }}
            options={subjectOptions}
            placeholder={catalogueState.loading ? "Loading subjects..." : "Select Subject"}
            loading={catalogueState.loading}
            searchable
            addNewLabel="+ Add New Subject"
            onAddNew={onOpenSubjectModal}
          />
          {catalogueState.error && (
            <button
              type="button"
              onClick={onRetryCatalogue}
              className="mt-1.5 text-left text-xs font-bold text-red-600 underline"
            >
              {catalogueState.error} — tap to retry
            </button>
          )}
        </div>

        {/* Chapter */}
        <div className="min-w-0">
          <PopupSelect
            label="Chapter"
            value={chapterId}
            onChange={(val) => {
              setChapterId(val);
              setTopicSlug("");
            }}
            options={chapterOptions}
            placeholder={
              !subjectId
                ? "Select Subject first"
                : chaptersState.loading
                  ? "Loading chapters..."
                  : chapters.length === 0
                    ? "No chapters yet — add one"
                    : "Select Chapter"
            }
            disabled={!subjectId}
            loading={chaptersState.loading}
            searchable
            addNewLabel="+ Add New Chapter"
            onAddNew={subjectId ? onOpenChapterModal : null}
            emptyMessage="No chapters found. Tap '+ Add New Chapter' below."
          />
          {chaptersState.loading && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-blue-600">
              <Spinner className="h-3.5 w-3.5" /> Fetching chapters...
            </p>
          )}
          {chaptersState.error && (
            <button
              type="button"
              onClick={onRetryChapters}
              className="mt-1.5 text-left text-xs font-bold text-red-600 underline"
            >
              {chaptersState.error} — tap to retry
            </button>
          )}
          {!chaptersState.loading &&
            !chaptersState.error &&
            subjectId &&
            chapters.length === 0 && (
              <p className="mt-1.5 text-xs text-slate-500">
                No chapters in this subject yet. Tap <b>+ Add New Chapter</b> inside the
                dropdown or <b>Sync Official Syllabus</b> at the top.
              </p>
            )}
        </div>

        {/* Topic */}
        <div className="min-w-0">
          <PopupSelect
            label="Topic (Optional)"
            value={topicSlug}
            onChange={setTopicSlug}
            options={topicOptions}
            placeholder={chapterId ? "Select Topic" : "Select Chapter first"}
            disabled={!chapterId}
            searchable
            addNewLabel="+ Add New Topic"
            onAddNew={chapterId ? onOpenTopicModal : null}
            emptyMessage="No topics yet. Tap '+ Add New Topic' below."
          />
          {chapterId && activeChapter && (activeChapter.topics?.length || 0) === 0 && (
            <p className="mt-1.5 text-xs text-slate-500">
              No topics yet — add one, or keep &ldquo;General / Whole Chapter&rdquo;.
            </p>
          )}
        </div>
      </div>

      {(subjectsFiltered || chaptersFiltered || showAllSyllabus) && (
        <button
          type="button"
          onClick={() => setShowAllSyllabus((v) => !v)}
          className="text-xs font-bold text-blue-700 underline underline-offset-2 hover:text-blue-900"
        >
          {showAllSyllabus
            ? `Filter back to ${profile.label} syllabus`
            : "Can't find your subject or chapter? Show all"}
        </button>
      )}
    </div>
  );
}
