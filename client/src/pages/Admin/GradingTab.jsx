import MathText from "../../components/common/MathText.jsx";
import Button from "../../components/ui/Button.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import { CheckCircleIcon, ClockIcon } from "../../components/ui/Icons.jsx";
import { formatDateIST } from "../../utils/format.js";

/**
 * Tab 4: Manual Grading for Subjective (Short / Long) Student Submissions.
 */
export default function GradingTab({
  pendingList,
  gradingLoading,
  activeGrading,
  setActiveGrading,
  marksDraft,
  setMarksDraft,
  gradingSaving,
  gradingOpening,
  onOpenGradingDetail,
  onSubmitManualGrades,
}) {
  if (activeGrading) {
    return (
      <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-extrabold text-[#0B1A4A] sm:text-lg">
              Grading: {activeGrading.resultItem.testId?.title || "Subjective Test"}
            </h2>
            <p className="text-xs text-slate-500 sm:text-sm">
              Student: {activeGrading.resultItem.userId?.fullName || "Student"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setActiveGrading(null)}>
            Back to Queue
          </Button>
        </div>

        {activeGrading.questions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No subjective questions found in this attempt.
          </p>
        ) : (
          <div className="space-y-4">
            {activeGrading.questions.map((q, idx) => (
              <div
                key={q.questionId}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="break-words text-sm font-semibold text-slate-900 sm:text-base">
                  Q{idx + 1}. <MathText text={q.content?.text || ""} />
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-700">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Student Written Answer
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words">
                    {q.studentResponse?.textAnswer || "No typed answer."}
                  </p>
                  {q.studentResponse?.answerSheetUrls?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {q.studentResponse.answerSheetUrls.map((url, i) => (
                        <a
                          key={i}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-xl border border-slate-200 transition-transform hover:scale-[1.02]"
                        >
                          <img
                            src={url}
                            alt={`Answer sheet ${i + 1}`}
                            className="h-36 object-cover"
                          />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="text-sm font-bold text-[#0B1A4A]">
                    Award Marks (Max {q.marks?.positive ?? 5}):
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={q.marks?.positive ?? 20}
                    step="0.5"
                    value={marksDraft[q.questionId] ?? 0}
                    onChange={(e) =>
                      setMarksDraft((prev) => ({
                        ...prev,
                        [q.questionId]: e.target.value,
                      }))
                    }
                    className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <Button
            variant="success"
            size="lg"
            icon={CheckCircleIcon}
            loading={gradingSaving}
            loadingText="Saving Grades..."
            onClick={onSubmitManualGrades}
            className="w-full sm:w-auto"
          >
            Finalize Grades
          </Button>
        </div>
      </div>
    );
  }

  if (gradingLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-slate-200 bg-white py-12 text-sm font-semibold text-slate-500">
        <Spinner className="h-7 w-7 text-blue-600" />
        <span>Loading grading queue...</span>
      </div>
    );
  }

  if (pendingList.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        No subjective attempts pending manual grading.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {pendingList.map((item) => (
        <div
          key={item._id}
          className="flex flex-col gap-3 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-[#0B1A4A]">
              {item.testId?.title || "Subjective Test"}
            </p>
            <p className="text-xs text-slate-600">
              {item.userId?.fullName || "Student"} (@{item.userId?.username || "user"}) •{" "}
              {formatDateIST(item.evaluatedAt)}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2.5 sm:justify-end">
            <span className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
              <ClockIcon className="h-4 w-4" />
              {item.pendingManualCount} Pending
            </span>
            <Button
              size="sm"
              variant="primary"
              loading={gradingOpening === item._id}
              loadingText="Opening..."
              disabled={Boolean(gradingOpening)}
              onClick={() => onOpenGradingDetail(item)}
            >
              Inspect &amp; Grade
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
