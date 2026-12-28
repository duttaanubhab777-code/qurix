import { MascotBanner } from "../../components/ui/BrandAssets.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { resultApi } from "../../services/result.api.js";
import { useToast } from "../../context/ToastContext.jsx";
import { formatDateIST, formatDuration, getErrorMessage, prettifySlug } from "../../utils/format.js";
import { formatPyqBadgeText, isPyqSource } from "../../utils/pyq.js";
import MathText from "../../components/common/MathText.jsx";
import DiagramImage from "../../components/ui/DiagramImage.jsx";
import {
  Card,
  Badge,
  Button,
  Skeleton,
  ErrorState,
  ProgressBar,
  ProgressRing,
  Segmented,
} from "../../components/ui/index.js";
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
import "../../styles/RichText.css";

const statusTone = (status) => {
  if (status === "CORRECT") return "success";
  if (status === "INCORRECT") return "danger";
  if (status === "PENDING_MANUAL") return "warning";
  if (status === "PARTIAL") return "info";
  return "neutral";
};

function BreakdownBlock({ title, items }) {
  if (!items?.length) return null;
  return (
    <div className="mt-5 border-t border-border pt-5">
      <h2 className="text-sm font-bold text-fg">{title}</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {items.map((row, idx) => {
          const total = row.totalQuestions || row.total || 0;
          const correct = row.correct || 0;
          const pct =
            row.accuracyPercent !== undefined
              ? Math.round(row.accuracyPercent)
              : total > 0
              ? Math.round((correct / total) * 100)
              : 0;
          const label = row.label || row.name || row.subjectName || row.chapterName || prettifySlug(row.topicSlug) || prettifySlug(row.key) || `Group ${idx + 1}`;
          return (
            <div
              key={row.key || row.subjectId || row.chapterId || row.topicSlug || idx}
              className="rounded-xl border border-border bg-surface-2/60 p-3.5"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-fg-muted">
                <span className="truncate text-fg">{label}</span>
                <span className="shrink-0">
                  {total > 0 ? `${correct}/${total} (${pct}%)` : `${pct}%`}
                </span>
              </div>
              <ProgressBar
                value={pct}
                max={100}
                tone={pct >= 75 ? "success" : pct >= 45 ? "primary" : "warning"}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ResultDetailPage() {
  const { resultId } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");

  const fetchResult = useCallback(() => {
    setLoading(true);
    setError("");
    resultApi
      .getById(resultId)
      .then((res) => setData(res?.data || null))
      .catch((err) => setError(getErrorMessage(err, "Could not load result details")))
      .finally(() => setLoading(false));
  }, [resultId]);

  useEffect(() => {
    fetchResult();
  }, [fetchResult]);

  const reviewItems = data?.reviewItems || [];
  const filteredItems = useMemo(() => {
    if (filter === "ALL") return reviewItems;
    return reviewItems.filter((item) => {
      const st = item.evaluation?.status || "UNANSWERED";
      return st === filter;
    });
  }, [reviewItems, filter]);

  const handleShare = async () => {
    if (!data?.result) return;
    const r = data.result;
    const summary = `Qurix Score: ${r.obtainedMarks}/${r.totalMarks} (${r.percentage ?? 0}% • Accuracy ${r.accuracyPercent ?? 0}%) on ${r.testId?.title || "Qurix Assessment"}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Qurix Result Scorecard", text: summary });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
        toast.success("Score summary copied to clipboard.");
      }
    } catch {
      // User cancelled share sheet
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Card className="space-y-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-24 w-full" />
        </Card>
        <Card className="space-y-3">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-44 w-full" />
        </Card>
      </div>
    );
  }

  if (error || !data?.result) {
    return (
      <ErrorState
        title="Could not load result"
        description={error || "Result not found."}
        onRetry={fetchResult}
      />
    );
  }

  const { result, attempt } = data;
  const pct = Math.max(0, Math.min(100, Math.round(Number(result.percentage) || 0)));
  const hasSubjective = reviewItems.some(
    (item) => item.type === "SHORT_ANSWER" || item.type === "LONG_ANSWER"
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/results"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-fg-muted transition-colors hover:text-fg"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          <span>Back to Results</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={handleShare}>
            Share Score
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            leftIcon={<DownloadIcon className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Download Answer Sheet PDF
          </Button>
        </div>
      </div>

      {/* 7-Day Auto-Delete Notice for Subjective Sheets */}
      {(hasSubjective || result.pendingManualCount > 0) && (
        <div className="no-print flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning-soft p-4 text-sm text-fg">
          <AlertTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          <div>
            <p className="font-bold">Board Subjective Grading &amp; 7-Day Sheet Expiry</p>
            <p className="mt-0.5 text-xs text-fg-muted">
              Model answers are unlocked below immediately for self-check. Pending subjective marks will update once reviewed by a teacher. Uploaded answer sheet photos are automatically deleted after 7 days — use{" "}
              <strong>Download Answer Sheet PDF</strong> to keep a permanent copy.
            </p>
          </div>
        </div>
      )}

      <MascotBanner className="no-print">
        <span>Great work! Review your score, topic strength, and model solutions below.</span>
      </MascotBanner>

      {/* Score Summary Card */}
      <Card className="print-card">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Badge tone={result.domain === "NON_ACADEMIC" ? "warning" : "primary"}>
              {result.domain === "NON_ACADEMIC" ? "Fun Quiz" : "Academic Assessment"}
            </Badge>
            <h1 className="text-2xl font-extrabold text-fg">
              {result.testId?.title || "Qurix Result Scorecard"}
            </h1>
            <p className="text-xs text-fg-muted">
              Evaluated {formatDateIST(result.evaluatedAt)}
              {attempt?.totalTimeSpentSec
                ? ` • Time Spent: ${formatDuration(attempt.totalTimeSpentSec)}`
                : ""}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {result.pointsAwarded > 0 && (
                <Badge tone="warning">
                  <SparklesIcon className="h-3.5 w-3.5" />+{result.pointsAwarded} Points
                </Badge>
              )}
              {attempt?.proctoring?.isDisqualifiedFromPoints && (
                <Badge tone="danger">
                  <ShieldCheckIcon className="h-3.5 w-3.5" />
                  Points Disqualified (Proctoring)
                </Badge>
              )}
            </div>
          </div>

          {/* Animated Score Ring */}
          <ProgressRing
            value={pct}
            size={96}
            strokeWidth={8}
            tone={pct >= 75 ? "success" : pct >= 45 ? "primary" : "warning"}
            label={`${pct}%`}
            sublabel="Score"
          />
        </div>

        {/* KPI Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-brand p-4 text-brand-fg">
            <p className="text-xs text-white/75">Score</p>
            <p className="mt-1 text-2xl font-extrabold">
              {result.obtainedMarks}
              <span className="text-sm font-normal text-white/75">/{result.totalMarks}</span>
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface-2 p-4">
            <p className="text-xs text-fg-muted">Percentage</p>
            <p className="mt-1 text-2xl font-extrabold text-fg">{result.percentage ?? 0}%</p>
          </div>
          <div className="rounded-xl border border-success/30 bg-success-soft p-4">
            <p className="text-xs text-success">Correct</p>
            <p className="mt-1 text-2xl font-extrabold text-success">{result.correctCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-danger/30 bg-danger-soft p-4">
            <p className="text-xs text-danger">Incorrect</p>
            <p className="mt-1 text-2xl font-extrabold text-danger">{result.incorrectCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface-2 p-4">
            <p className="text-xs text-fg-muted">Accuracy</p>
            <p className="mt-1 text-2xl font-extrabold text-primary">
              {result.accuracyPercent ?? 0}%
            </p>
          </div>
        </div>

        {/* Section / Subject / Chapter / Topic Breakdowns */}
        <BreakdownBlock title="Section Performance" items={result.sectionBreakdown} />
        <BreakdownBlock title="Subject Breakdown" items={result.subjectBreakdown} />
        <BreakdownBlock title="Chapter Breakdown" items={result.chapterBreakdown} />
        <BreakdownBlock title="Topic Breakdown" items={result.topicBreakdown} />
      </Card>

      {/* Question-by-Question Review with Immediate Model Answers */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-fg">
            Question Review &amp; Model Solutions ({filteredItems.length} / {reviewItems.length})
          </h2>

          <div className="no-print">
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "ALL", label: "All" },
                { value: "INCORRECT", label: "Incorrect" },
                { value: "CORRECT", label: "Correct" },
                { value: "UNANSWERED", label: "Skipped" },
              ]}
            />
          </div>
        </div>

        {filteredItems.map((item) => {
          const idx = reviewItems.indexOf(item);
          const ev = item.evaluation || {};
          const resp = item.studentResponse || {};
          const modelAns = item.modelAnswer || {};
          const solution = item.modelSolution || {};
          const teacherFeedback = ev.teacherFeedback || ev.feedback || ev.remarks || "";

          return (
            <Card key={item.questionId} className="print-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-brand px-2.5 py-1 text-xs font-bold text-brand-fg">
                    Q{idx + 1}
                  </span>
                  <Badge tone="neutral">{item.type.replace(/_/g, " ")}</Badge>
                  <Badge tone="neutral">{item.difficulty}</Badge>
                  {isPyqSource(item.source) && (
                    <span className="rounded-full border border-purple-300/60 bg-purple-500/15 px-2.5 py-0.5 text-xs font-extrabold text-purple-700 dark:text-purple-200">
                      {formatPyqBadgeText(item.source)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(ev.status)}>
                    {ev.status === "CORRECT" && <CheckCircleIcon className="h-3.5 w-3.5" />}
                    {ev.status === "INCORRECT" && <XCircleIcon className="h-3.5 w-3.5" />}
                    {ev.status === "PENDING_MANUAL" && <ClockIcon className="h-3.5 w-3.5" />}
                    <span>{(ev.status || "UNANSWERED").replace(/_/g, " ")}</span>
                  </Badge>
                  <span className="text-xs font-bold text-fg">
                    {ev.marksAwarded ?? 0} / {item.marks?.positive ?? 0}
                  </span>
                </div>
              </div>

              <div className="q-rich mt-3 text-[15px] leading-[1.8] text-fg sm:text-base">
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
                    let cls = "border-border bg-surface-2/60";
                    if (isCorrect) cls = "border-success/50 bg-success-soft/70";
                    else if (isPicked && !isCorrect) cls = "border-danger/50 bg-danger-soft/70";

                    return (
                      <div
                        key={opt.key}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${cls}`}
                      >
                        <span className="font-bold text-fg">{opt.key}.</span>
                        <div className="q-rich flex-1 space-y-2 text-fg">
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
                        {isCorrect && <Badge tone="success">Model</Badge>}
                        {isPicked && !isCorrect && <Badge tone="danger">Yours</Badge>}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Numerical Answer Comparison */}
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
                  <div className="mt-3 flex flex-wrap gap-4 rounded-xl border border-border bg-surface-2 p-3 text-xs text-fg">
                    <span>
                      <strong>Your Answer:</strong> {resp.numericalAnswer ?? "Unanswered"}
                    </span>
                    <span className="text-success">
                      <strong>Model Answer:</strong> {mDisplay}
                      {modelAns.tolerance ? ` (±${modelAns.tolerance})` : ""}
                      {modelAns.unit ? ` ${modelAns.unit}` : ""}
                    </span>
                  </div>
                );
              })()}

              {/* Written Answer + Lightbox Images */}
              {(item.type === "SHORT_ANSWER" || item.type === "LONG_ANSWER") && (
                <div className="mt-3 space-y-2 rounded-xl border border-border bg-surface-2 p-3.5 text-xs">
                  <p className="font-bold text-fg">Your Written Response:</p>
                  <p className="whitespace-pre-wrap text-fg-muted">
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

              {/* Teacher Feedback Block (from manual grading) */}
              {teacherFeedback && (
                <div className="mt-3 rounded-xl border border-warning/40 bg-warning-soft/70 p-3.5 text-xs">
                  <p className="font-bold uppercase tracking-wide text-warning">
                    Teacher Feedback
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-fg">{teacherFeedback}</p>
                </div>
              )}

              {/* Model Solution */}
              {(solution.content?.text ||
                solution.content?.assets?.length > 0 ||
                solution.hint ||
                modelAns.textAnswer ||
                modelAns.modelAnswerText) && (
                <div className="mt-4 rounded-xl border border-info/30 bg-info-soft/50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-info">
                    Model Solution
                  </p>
                  {(modelAns.textAnswer || modelAns.modelAnswerText) && (
                    <div className="mt-1.5 text-sm font-medium text-fg">
                      <MathText text={modelAns.textAnswer || modelAns.modelAnswerText} />
                    </div>
                  )}
                  {solution.content?.text && (
                    <div className="mt-2 text-[14px] leading-7 text-fg">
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
                        />
                      ))}
                    </div>
                  )}
                  {solution.hint && (
                    <p className="mt-2 text-xs text-fg-muted">
                      <strong>Hint:</strong> <MathText text={solution.hint} />
                    </p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </section>
    </div>
  );
}
