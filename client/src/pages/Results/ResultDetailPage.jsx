import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { resultApi } from "../../services/result.api.js";
import { formatDateIST, formatDuration, getErrorMessage } from "../../utils/format.js";
import MathText from "../../components/common/MathText.jsx";
import DiagramImage from "../../components/ui/DiagramImage.jsx";
import {
  DownloadIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  AlertTriangleIcon,
  ChevronLeftIcon,
  SparklesIcon,
  ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";

const statusStyle = (status) => {
  if (status === "CORRECT") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "INCORRECT") return "bg-red-50 text-red-700 border-red-200";
  if (status === "PENDING_MANUAL") return "bg-amber-50 text-amber-800 border-amber-200";
  if (status === "PARTIAL") return "bg-sky-50 text-sky-700 border-sky-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
};

export default function ResultDetailPage() {
  const { resultId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    resultApi
      .getById(resultId)
      .then((res) => setData(res?.data || null))
      .catch((err) => setError(getErrorMessage(err, "Could not load result details")))
      .finally(() => setLoading(false));
  }, [resultId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl bg-white border border-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-white border border-slate-200" />
      </div>
    );
  }

  if (error || !data?.result) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error || "Result not found."}
      </div>
    );
  }

  const { result, attempt, reviewItems = [] } = data;
  const hasSubjective = reviewItems.some(
    (item) => item.type === "SHORT_ANSWER" || item.type === "LONG_ANSWER"
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/results"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#0B1A4A]"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          <span>Back to Results</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0B1A4A] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <DownloadIcon className="h-4 w-4" />
          <span>Download Answer Sheet PDF</span>
        </button>
      </div>

      {/* 7-Day Auto-Delete Notice for Subjective Sheets */}
      {(hasSubjective || result.pendingManualCount > 0) && (
        <div className="no-print flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Board Subjective Grading &amp; 7-Day Sheet Expiry</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Model answers are unlocked below immediately for self-check. Pending subjective marks will update once reviewed by a teacher. Uploaded answer sheet photos are automatically deleted after 7 days — use <strong>Download Answer Sheet PDF</strong> to keep a permanent copy.
            </p>
          </div>
        </div>
      )}

      {/* Score Summary Card */}
      <section className="print-card rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
              {result.domain === "NON_ACADEMIC" ? "Fun Quiz" : "Academic Assessment"}
            </span>
            <h1 className="mt-2 text-2xl font-bold text-[#0B1A4A]">
              {result.testId?.title || "Qurix Result Scorecard"}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Evaluated {formatDateIST(result.evaluatedAt)}
              {attempt?.totalTimeSpentSec
                ? ` • Time Spent: ${formatDuration(attempt.totalTimeSpentSec)}`
                : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {result.pointsAwarded > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-3.5 py-2 text-sm font-bold text-amber-700 border border-amber-200">
                <SparklesIcon className="h-4 w-4" />
                <span>+{result.pointsAwarded} Points</span>
              </div>
            )}
            {attempt?.proctoring?.isDisqualifiedFromPoints && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 border border-red-200">
                <ShieldCheckIcon className="h-4 w-4" />
                <span>Points Disqualified (Proctoring)</span>
              </div>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-[#0B1A4A] p-4 text-white">
            <p className="text-xs text-sky-200">Score</p>
            <p className="mt-1 text-2xl font-bold">
              {result.obtainedMarks}
              <span className="text-sm font-normal text-sky-200">/{result.totalMarks}</span>
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Percentage</p>
            <p className="mt-1 text-2xl font-bold text-[#0B1A4A]">{result.percentage ?? 0}%</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-xs text-emerald-700">Correct</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{result.correctCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50/70 p-4">
            <p className="text-xs text-red-700">Incorrect</p>
            <p className="mt-1 text-2xl font-bold text-red-700">{result.incorrectCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs text-slate-500">Accuracy</p>
            <p className="mt-1 text-2xl font-bold text-blue-600">{result.accuracyPercent ?? 0}%</p>
          </div>
        </div>

        {/* Section Breakdown */}
        {result.sectionBreakdown?.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h2 className="text-sm font-bold text-[#0B1A4A]">Section Performance</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {result.sectionBreakdown.map((sec) => {
                const pct =
                  sec.totalQuestions > 0
                    ? Math.round(((sec.correct || 0) / sec.totalQuestions) * 100)
                    : 0;
                return (
                  <div
                    key={sec.key}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>{sec.label || sec.key}</span>
                      <span>
                        {sec.correct}/{sec.totalQuestions} correct ({pct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-blue-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Question-by-Question Review with Immediate Model Answers */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-[#0B1A4A]">
          Question Review &amp; Model Solutions ({reviewItems.length})
        </h2>

        {reviewItems.map((item, idx) => {
          const ev = item.evaluation || {};
          const resp = item.studentResponse || {};
          const modelAns = item.modelAnswer || {};
          const solution = item.modelSolution || {};

          return (
            <article
              key={item.questionId}
              className="print-card rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#0B1A4A] px-2.5 py-1 text-xs font-bold text-white">
                    Q{idx + 1}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                    {item.type.replace(/_/g, " ")}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                    {item.difficulty}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${statusStyle(
                      ev.status
                    )}`}
                  >
                    {ev.status === "CORRECT" && <CheckCircleIcon className="h-3.5 w-3.5" />}
                    {ev.status === "INCORRECT" && <XCircleIcon className="h-3.5 w-3.5" />}
                    {ev.status === "PENDING_MANUAL" && <ClockIcon className="h-3.5 w-3.5" />}
                    <span>{(ev.status || "UNANSWERED").replace(/_/g, " ")}</span>
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    {ev.marksAwarded ?? 0} / {item.marks?.positive ?? 0}
                  </span>
                </div>
              </div>

              <div className="mt-3 text-[15px] sm:text-base font-semibold leading-relaxed text-slate-950">
                <MathText text={item.content?.text || ""} />
              </div>
              {item.content?.assets?.length > 0 && (
                <div className="mt-3 space-y-3">
                  {item.content.assets.map((asset, i) => (
                    <DiagramImage
                      key={asset.publicId || i}
                      src={asset.secureUrl || asset.url}
                      alt={asset.altText || asset.alt || `Question diagram ${i + 1}`}
                      variant="full"
                    />
                  ))}
                </div>
              )}

              {/* Options Review */}
              {item.options?.length > 0 && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {item.options.map((opt) => {
                    const isCorrect = (modelAns.correctOptions || []).includes(opt.key);
                    const isPicked = (resp.selectedOptions || []).includes(opt.key);
                    let cls = "border-slate-200 bg-slate-50/50";
                    if (isCorrect) cls = "border-emerald-400 bg-emerald-50/70";
                    else if (isPicked && !isCorrect) cls = "border-red-300 bg-red-50/70";

                    return (
                      <div
                        key={opt.key}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${cls}`}
                      >
                        <span className="font-bold text-[#0B1A4A]">{opt.key}.</span>
                        <div className="flex-1 space-y-2 text-slate-800">
                          {opt.content?.text && <MathText text={opt.content.text} />}
                          {opt.content?.assets?.length > 0 && (
                            <div className="space-y-2">
                              {opt.content.assets.map((asset, aIdx) => (
                                <DiagramImage
                                  key={asset.publicId || aIdx}
                                  src={asset.secureUrl || asset.url}
                                  alt={asset.altText || `Option ${opt.key}`}
                                  variant="option"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                        {isCorrect && (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Model
                          </span>
                        )}
                        {isPicked && !isCorrect && (
                          <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Yours
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Numerical / Subjective Answer Comparison */}
              {(item.type === "NUMERICAL" || item.type === "INTEGER") && (() => {
                const mVal = modelAns.numericValue ?? modelAns.numericalValue;
                const mMin = modelAns.numericRange?.min ?? modelAns.rangeMin;
                const mMax = modelAns.numericRange?.max ?? modelAns.rangeMax;
                const mDisplay =
                  mVal !== null && mVal !== undefined
                    ? String(mVal)
                    : mMin !== null && mMin !== undefined && mMax !== null && mMax !== undefined
                    ? `${mMin} – ${mMax}`
                    : "—";
                return (
                  <div className="mt-3 flex flex-wrap gap-4 rounded-xl bg-slate-50 p-3 text-xs">
                    <span>
                      <strong>Your Answer:</strong>{" "}
                      {resp.numericalAnswer ?? "Unanswered"}
                    </span>
                    <span className="text-emerald-700">
                      <strong>Model Answer:</strong> {mDisplay}
                      {modelAns.tolerance ? ` (±${modelAns.tolerance})` : ""}
                      {modelAns.unit ? ` ${modelAns.unit}` : ""}
                    </span>
                  </div>
                );
              })()}

              {(item.type === "SHORT_ANSWER" || item.type === "LONG_ANSWER") && (
                <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <p className="font-bold text-slate-700">Your Written Response:</p>
                  <p className="whitespace-pre-wrap text-slate-700">
                    {resp.textAnswer || "No typed response."}
                  </p>
                  {resp.answerSheetUrls?.length > 0 && (
                    <div className="space-y-3 pt-2">
                      {resp.answerSheetUrls.map((url, i) => (
                        <DiagramImage
                          key={i}
                          src={url}
                          alt={`Answer sheet ${i + 1}`}
                          variant="full"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Model Solution */}
              {(solution.content?.text || solution.content?.assets?.length > 0 || solution.hint || modelAns.textAnswer || modelAns.modelAnswerText) && (
                <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-800">
                    Model Solution
                  </p>
                  {(modelAns.textAnswer || modelAns.modelAnswerText) && (
                    <div className="mt-1.5 text-sm font-medium text-slate-800">
                      <MathText text={modelAns.textAnswer || modelAns.modelAnswerText} />
                    </div>
                  )}
                  {solution.content?.text && (
                    <div className="mt-2 text-[14px] leading-7 text-slate-800">
                      <MathText text={solution.content.text} />
                    </div>
                  )}
                  {solution.content?.assets?.length > 0 && (
                    <div className="mt-3 space-y-3">
                      {solution.content.assets.map((asset, i) => (
                        <DiagramImage
                          key={asset.publicId || i}
                          src={asset.secureUrl || asset.url}
                          alt={asset.altText || asset.alt || `Solution diagram ${i + 1}`}
                          variant="full"
                          className="border-blue-200/90"
                        />
                      ))}
                    </div>
                  )}
                  {solution.hint && (
                    <p className="mt-2 text-xs text-slate-600">
                      <strong>Hint:</strong> <MathText text={solution.hint} />
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
