import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { useDebounce } from "../../../hooks/useDebounce.js";
import { passageApi } from "../../../services/passage.api.js";
import { catalogueApi } from "../../../services/catalogue.api.js";
import { uploadApi } from "../../../services/upload.api.js";
import { getErrorMessage } from "../../../utils/format.js";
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

  // Filters
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const debouncedSearch = useDebounce(filters.search, 350);

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  // Linked questions drawer per passage card
  const [expandedId, setExpandedId] = useState(null);
  const [linkedMap, setLinkedMap] = useState({});
  const [loadingLinkedId, setLoadingLinkedId] = useState(null);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Load subjects once
  useEffect(() => {
    catalogueApi
      .listSubjects({ isActive: true, limit: 100 })
      .then((res) => setSubjects(res?.data?.subjects || []))
      .catch(() => {});
  }, []);

  // Load filter chapters when filter subject changes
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

  // Load form chapters when editor subject changes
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

  const handleCloseEditor = useCallback(() => {
    if (!saving) setEditorOpen(false);
  }, [saving]);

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

  const updateForm = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleCropConfirm = async (croppedFile, dims) => {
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
        altText: form.title.trim() ? `${form.title.trim()} diagram` : "Passage diagram",
      };
      setForm((prev) => ({ ...prev, assets: [...prev.assets, assetObj] }));
      setCropFile(null);
      toast.success("Passage diagram uploaded.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload diagram image"));
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleRemoveAsset = (publicId) => {
    setForm((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.publicId !== publicId),
    }));
    // Only delete immediately if it was newly uploaded during this unsaved session
    const existedBefore = editing?.content?.assets?.some((a) => a.publicId === publicId);
    if (!existedBefore) {
      uploadApi.deleteAsset(publicId).catch(() => {});
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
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
          altText: a.altText || "",
        })),
      },
    };

    setSaving(true);
    try {
      if (editing) {
        await passageApi.update(editing._id, payload);
        toast.success("Passage updated.");
      } else {
        await passageApi.create(payload);
        toast.success("Passage created.");
      }
      setEditorOpen(false);
      loadPassages();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save passage"));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLinked = async (passageId) => {
    if (expandedId === passageId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(passageId);
    if (linkedMap[passageId]) return;

    setLoadingLinkedId(passageId);
    try {
      const res = await passageApi.getById(passageId, { includeQuestions: true });
      const qs = res?.data?.passage?.questions || [];
      setLinkedMap((prev) => ({ ...prev, [passageId]: qs }));
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not load linked questions"));
    } finally {
      setLoadingLinkedId(null);
    }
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

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">Passages</h1>
            <Badge tone="neutral">{totalPassages} Total</Badge>
          </div>
          <p className="mt-1 text-sm text-fg-muted">
            Create and organize comprehension passages with subject/chapter tags, LaTeX, and diagrams.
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
                    <p className="text-xs font-extrabold uppercase tracking-wider text-fg-muted">
                      Linked Questions
                    </p>
                    {loadingLinkedId === p._id ? (
                      <Skeleton className="h-10 w-full" />
                    ) : linkedQuestions.length === 0 ? (
                      <p className="text-xs text-fg-muted">
                        No questions are linked to this passage yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {linkedQuestions.map((q, idx) => (
                          <div
                            key={q._id}
                            className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line bg-surface p-3"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                                <span className="text-primary">
                                  Q{q.passageOrder || idx + 1}
                                </span>
                                <Badge tone="neutral">{q.type}</Badge>
                                <Badge tone="neutral">{q.status}</Badge>
                              </div>
                              <div className="line-clamp-2 text-xs text-fg">
                                <MathText text={q.content?.text || ""} />
                              </div>
                            </div>
                            <Button
                              size="xs"
                              variant="secondary"
                              leftIcon={<EditIcon className="h-3.5 w-3.5" />}
                              onClick={() => navigate(`/admin?edit=${q._id}`)}
                            >
                              Edit
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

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
                    if (f) setCropFile(f);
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
                      onClick={() => handleRemoveAsset(a.publicId)}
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

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={handleCloseEditor} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? "Save Changes" : "Create Passage"}
            </Button>
          </div>
        </form>
      </Sheet>

      {cropFile && (
        <ImageCropModal
          file={cropFile}
          title="Crop Passage Diagram"
          onCancel={() => setCropFile(null)}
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
