import { useState } from "react";
import MathText from "../../components/common/MathText.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import {
  CheckCircleIcon,
  EditIcon,
  TrashIcon,
  XCircleIcon,
} from "../../components/ui/Icons.jsx";
import { Chip, Field, inputCls } from "./StudioParts.jsx";
import { TYPE_META } from "./questionProfiles.js";

/**
 * Tab 3: Review Queue with diagram previews, edit-in-studio, reject notes, and admin delete.
 */
export default function ReviewQueueTab({
  reviewList,
  reviewLoading,
  reviewFilter,
  setReviewFilter,
  reviewBusyId,
  isAdmin,
  onRefresh,
  onReviewDecision,
  onEditQuestion,
  onDeleteQuestion,
}) {
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNotes, setRejectNotes] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget || !rejectNotes.trim()) return;
    await onReviewDecision(rejectTarget._id, "REJECT", rejectNotes.trim());
    setRejectTarget(null);
    setRejectNotes("");
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await onDeleteQuestion?.(deleteTarget._id);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Chip
            active={reviewFilter === "PENDING_REVIEW"}
            onClick={() => setReviewFilter("PENDING_REVIEW")}
          >
            Pending Review
          </Chip>
          <Chip
            active={reviewFilter === "DRAFT"}
            onClick={() => setReviewFilter("DRAFT")}
          >
            Drafts
          </Chip>
          <Chip
            active={reviewFilter === "REJECTED"}
            onClick={() => setReviewFilter("REJECTED")}
          >
            Rejected
          </Chip>
        </div>
        <Button
          size="xs"
          variant="outline"
          loading={reviewLoading}
          loadingText="Refreshing..."
          onClick={onRefresh}
        >
          Refresh
        </Button>
      </div>

      {reviewLoading ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-slate-200 bg-white py-12 text-sm font-semibold text-slate-500">
          <Spinner className="h-7 w-7 text-blue-600" />
          <span>Loading questions...</span>
        </div>
      ) : reviewList.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No {reviewFilter.toLowerCase().replace("_", " ")} questions right now.
        </div>
      ) : (
        <div className="space-y-3">
          {reviewList.map((q) => {
            const approving = reviewBusyId === `${q._id}:APPROVE`;
            const rejecting = reviewBusyId === `${q._id}:REJECT`;
            const deleting = reviewBusyId === `${q._id}:DELETE`;
            const correctKeys = q.answer?.correctOptions || [];

            return (
              <div
                key={q._id}
                className="flex flex-col gap-4 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">
                      {TYPE_META[q.type]?.label || q.type}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                      {q.difficulty}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                      {q.language}
                    </span>
                    {q.subjectId?.name && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                        {q.subjectId.name}
                      </span>
                    )}
                    {q.chapterId?.title && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                        {q.chapterId.title}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {onEditQuestion && (
                      <Button
                        size="xs"
                        variant="soft"
                        icon={EditIcon}
                        disabled={Boolean(reviewBusyId)}
                        onClick={() => onEditQuestion(q._id)}
                      >
                        Edit
                      </Button>
                    )}
                    {isAdmin && onDeleteQuestion && (
                      <Button
                        size="xs"
                        variant="ghost"
                        icon={TrashIcon}
                        loading={deleting}
                        disabled={Boolean(reviewBusyId)}
                        onClick={() => setDeleteTarget(q)}
                        className="text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>

                <div className="break-words text-sm leading-relaxed text-slate-900 sm:text-base">
                  <MathText text={q.content?.text || ""} />
                </div>

                {q.content?.assets?.length > 0 && (
                  <div className="flex flex-wrap gap-2.5">
                    {q.content.assets.map((asset, i) => (
                      <img
                        key={asset.publicId || i}
                        src={asset.secureUrl || asset.url}
                        alt={asset.altText || `Question diagram ${i + 1}`}
                        className="max-h-48 rounded-xl border border-slate-200 bg-slate-50 object-contain"
                      />
                    ))}
                  </div>
                )}

                {q.options?.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const isCorrect = correctKeys.includes(opt.key);
                      return (
                        <div
                          key={opt.key}
                          className={`rounded-xl border px-3 py-2 text-xs ${
                            isCorrect
                              ? "border-emerald-300 bg-emerald-50/70 font-semibold text-emerald-900"
                              : "border-slate-200 bg-slate-50/60 text-slate-700"
                          }`}
                        >
                          <div className="flex items-start gap-1.5">
                            <span className="font-extrabold">{opt.key}.</span>
                            {opt.content?.text && <MathText text={opt.content.text} />}
                          </div>
                          {opt.content?.assets?.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {opt.content.assets.map((asset, aIdx) => (
                                <img
                                  key={asset.publicId || aIdx}
                                  src={asset.secureUrl || asset.url}
                                  alt={asset.altText || `Option ${opt.key}`}
                                  className="max-h-24 rounded-lg border border-slate-200 bg-white object-contain"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {q.solution?.content?.assets?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {q.solution.content.assets.map((asset, i) => (
                      <img
                        key={asset.publicId || i}
                        src={asset.secureUrl || asset.url}
                        alt={asset.altText || `Solution diagram ${i + 1}`}
                        className="max-h-36 rounded-xl border border-blue-200 bg-blue-50/30 object-contain"
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {reviewFilter !== "REJECTED" && (
                    <Button
                      size="sm"
                      variant="success"
                      icon={CheckCircleIcon}
                      loading={approving}
                      loadingText="Approving..."
                      disabled={Boolean(reviewBusyId)}
                      onClick={() => onReviewDecision(q._id, "APPROVE")}
                      className="flex-1 sm:flex-none"
                    >
                      Approve
                    </Button>
                  )}
                  {reviewFilter !== "REJECTED" ? (
                    <Button
                      size="sm"
                      variant="danger"
                      icon={XCircleIcon}
                      loading={rejecting}
                      loadingText="Rejecting..."
                      disabled={Boolean(reviewBusyId)}
                      onClick={() => {
                        setRejectTarget(q);
                        setRejectNotes("");
                      }}
                      className="flex-1 sm:flex-none"
                    >
                      Reject
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={reviewBusyId === `${q._id}:RESTORE_DRAFT`}
                      disabled={Boolean(reviewBusyId)}
                      onClick={() => onReviewDecision(q._id, "RESTORE_DRAFT")}
                    >
                      Restore to Draft
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject question"
        subtitle="Add a short reason so the author knows what to fix"
        icon={XCircleIcon}
        tone="red"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="reject-question-form"
              variant="danger"
              disabled={!rejectNotes.trim()}
              loading={Boolean(rejectTarget && reviewBusyId === `${rejectTarget._id}:REJECT`)}
              loadingText="Rejecting..."
            >
              Confirm Reject
            </Button>
          </>
        }
      >
        <form id="reject-question-form" onSubmit={handleConfirmReject}>
          <Field label="Review note (required)">
            <textarea
              rows={3}
              required
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="e.g. Option B has a typo in the denominator."
              className={inputCls}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete question?"
        subtitle="This cannot be undone"
        icon={TrashIcon}
        tone="red"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={TrashIcon}
              loading={Boolean(deleteTarget && reviewBusyId === `${deleteTarget._id}:DELETE`)}
              loadingText="Deleting..."
              onClick={handleConfirmDelete}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This permanently deletes the question and its uploaded images.
        </p>
      </Modal>
    </div>
  );
}
