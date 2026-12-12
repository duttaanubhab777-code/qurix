import PopupSelect from "../../components/ui/PopupSelect.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { Chip, Field, inputCls, labelCls } from "./StudioParts.jsx";
import { FUN_CATEGORIES } from "./questionProfiles.js";
import { normalizeSlug } from "./questionForm.js";

/**
 * Step 1: Adaptive Syllabus (Subject -> Chapter -> Topic) or Fun Quiz Category picker.
 */
export default function SyllabusSection({
  domain,
  profile,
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
  if (domain === "NON_ACADEMIC") {
    const isCustom = !FUN_CATEGORIES.some((c) => c.value === categorySlug);
    return (
      <div className="space-y-3">
        <p className={labelCls}>Quiz Category</p>
        <div className="flex flex-wrap gap-2">
          {FUN_CATEGORIES.map((c) => (
            <Chip
              key={c.value}
              active={categorySlug === c.value}
              onClick={() => setCategorySlug(c.value)}
              activeClass="border-fuchsia-600 bg-gradient-to-b from-fuchsia-600 to-purple-600 text-white shadow-sm"
            >
              {c.label}
            </Chip>
          ))}
        </div>
        <Field
          label="Or type a custom category"
          hint="Letters, numbers and dashes only — e.g. cricket-trivia"
        >
          <input
            type="text"
            value={isCustom ? categorySlug : ""}
            onChange={(e) => setCategorySlug(normalizeSlug(e.target.value))}
            placeholder="cricket-trivia"
            className={inputCls}
          />
        </Field>
      </div>
    );
  }

  return (
    <div className="space-y-4">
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
