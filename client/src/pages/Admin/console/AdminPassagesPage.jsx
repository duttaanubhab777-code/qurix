import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { passageApi } from "../../../services/passage.api.js";
import { getErrorMessage } from "../../../utils/format.js";
import MathText from "../../../components/common/MathText.jsx";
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
import { BookOpenIcon, PlusIcon, TrashIcon } from "../../../components/ui/Icons.jsx";

export default function AdminPassagesPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [passages, setPassages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadPassages = useCallback(() => {
    setLoading(true);
    setError("");
    passageApi
      .list({ limit: 50 })
      .then((res) => setPassages(res?.data?.passages || res?.data?.items || []))
      .catch((err) => setError(getErrorMessage(err, "Could not load passages")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadPassages();
  }, [loadPassages]);

  const openCreate = () => {
    setEditing(null);
    setTitle("");
    setBodyText("");
    setEditorOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setTitle(p.title || "");
    setBodyText(p.content?.text || "");
    setEditorOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim() || !bodyText.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        content: { text: bodyText.trim(), assets: editing?.content?.assets || [] },
      };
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

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">Passages</h1>
          <p className="mt-1 text-sm text-fg-muted">
            Create and manage comprehension passages shared across paragraph-based questions.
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
            title="No passages yet"
            description="Add a comprehension passage to link multiple JEE Advanced or Board questions to it."
            action={
              <Button size="sm" variant="primary" onClick={openCreate}>
                Create First Passage
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {passages.map((p) => (
            <Card key={p._id} className="space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-fg">{p.title}</h2>
                  {p.linkedQuestionCount !== undefined && (
                    <Badge tone="neutral" className="mt-1">
                      {p.linkedQuestionCount} linked question(s)
                    </Badge>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <Button size="xs" variant="secondary" onClick={() => openEdit(p)}>
                    Edit
                  </Button>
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
              <div className="line-clamp-3 text-xs leading-relaxed text-fg-muted">
                <MathText text={p.content?.text || ""} />
              </div>
            </Card>
          ))}
        </div>
      )}

      <Sheet
        open={editorOpen}
        onClose={() => !saving && setEditorOpen(false)}
        title={editing ? "Edit Passage" : "New Passage"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Passage Title" htmlFor="passage-title">
            <Input
              id="passage-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Paragraph on Electromagnetic Induction"
            />
          </Field>
          <Field label="Passage Content (supports LaTeX $...$)" htmlFor="passage-body">
            <Textarea
              id="passage-body"
              rows={6}
              required
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Write the comprehension paragraph..."
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? "Save Changes" : "Create Passage"}
            </Button>
          </div>
        </form>
      </Sheet>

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
