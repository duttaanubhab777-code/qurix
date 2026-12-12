import { useState } from "react";
import MathText from "../../components/common/MathText.jsx";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { CheckCircleIcon, XCircleIcon } from "../../components/ui/Icons.jsx";
import { Chip, Field, inputCls } from "./StudioParts.jsx";
import { TYPE_META } from "./questionProfiles.js";

/**
 * Tab 3: Review Queue (fixes backend action payload & adds rejection-note popup).
 */
export default function ReviewQueueTab({
  reviewList,
  reviewLoading,
  reviewFilter,
  setReviewFilter,
  reviewBusyId,
  onRefresh,
  onReviewDecision,
}) {
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectNotes, setRejectNotes] = useState("");

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget || !rejectNotes.trim()) return;
    await onReviewDecision(rejectTarget._id, "REJECT", rejectNotes.trim());
    setRejectTarget(null);
    setRejectNotes("");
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
          No {reviewFilter === "PENDING_REVIEW" ? "pending review" : "draft"} questions right now.
        </div>
      ) : (
        <div className="space-y-3">
          {reviewList.map((q) => {
            const approving = reviewBusyId === `${q._id}:APPROVE`;
            const rejecting = reviewBusyId === `${q._id}:REJECT`;
            return (
              <div
                key={q._id}
                className="flex flex-col gap-4 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-start sm:justify-between sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-2">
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
                  <div className="break-words text-sm leading-relaxed text-slate-900 sm:text-base">
                    <MathText text={q.content?.text || ""} />
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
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
    </div>
  );
}
