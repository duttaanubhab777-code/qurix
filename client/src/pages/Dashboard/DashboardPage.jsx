import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { resultApi } from "../../services/result.api.js";
import { testApi } from "../../services/test.api.js";
import { formatDateIST, formatDuration, getErrorMessage } from "../../utils/format.js";
import {
  TrophyIcon,
  FlameIcon,
  ChartBarIcon,
  ClipboardCheckIcon,
  PlayIcon,
  ArrowRightIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
} from "../../components/ui/Icons.jsx";

export default function DashboardPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [activeAttempts, setActiveAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadDashboard = () => {
    setLoading(true);
    setLoadError("");
    Promise.all([
      resultApi.getOverview(),
      testApi.listActiveAttempts().catch(() => ({ data: { activeAttempts: [] } })),
    ])
      .then(([ovRes, activeRes]) => {
        setOverview(ovRes.data);
        setActiveAttempts(activeRes?.data?.activeAttempts || []);
      })
      .catch((err) => {
        setLoadError(getErrorMessage(err, "Could not load dashboard analytics"));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const gam = overview?.gamification || user?.gamification || {};
  const summary = overview?.summary || {
    totalTests: 0,
    avgAccuracy: 0,
    avgPercentage: 0,
    pendingManualTests: 0,
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#0B1A4A] p-6 text-white shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Level {gam.level || 1} Scholar
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold">
            Welcome back, {user?.fullName}
          </h1>
          <p className="mt-1 text-sm text-blue-100">
            Keep your daily streak alive and target your weak topics to climb the leaderboard.
          </p>
        </div>
        <Link
          to="/practice"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 transition-colors"
        >
          <PlayIcon className="w-4 h-4" />
          <span>Start New Test</span>
        </Link>
      </div>

      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadDashboard}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {activeAttempts.length > 0 && (
        <div className="space-y-3">
          {activeAttempts.map((a) => (
            <div
              key={a.attemptId}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-xs"
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                  Test In Progress • {formatDuration(a.remainingSec)} left
                </p>
                <h2 className="mt-0.5 text-base font-bold text-slate-900">
                  {a.testTitle}
                </h2>
                <p className="text-xs text-slate-600">
                  Answered {a.answeredCount} / {a.totalQuestions} questions • {a.totalMarks} Marks
                </p>
              </div>
              <Link
                to={`/test/${a.attemptId}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B1A4A] px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-900 transition-colors"
              >
                <PlayIcon className="w-3.5 h-3.5" />
                <span>Resume Test</span>
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Total Points",
            value: gam.totalPoints || 0,
            sub: `Academic: ${gam.academicPoints || 0} • Fun: ${gam.nonAcademicPoints || 0}`,
            icon: TrophyIcon,
            color: "text-amber-600 bg-amber-50",
          },
          {
            label: "Daily Streak",
            value: `${gam.currentStreak || 0} days`,
            sub: `Longest: ${gam.longestStreak || 0} days`,
            icon: FlameIcon,
            color: "text-orange-600 bg-orange-50",
          },
          {
            label: "Avg Accuracy",
            value: `${summary.avgAccuracy}%`,
            sub: `Avg Score: ${summary.avgPercentage}%`,
            icon: ChartBarIcon,
            color: "text-blue-600 bg-blue-50",
          },
          {
            label: "Tests Completed",
            value: summary.totalTests,
            sub:
              summary.pendingManualTests > 0
                ? `${summary.pendingManualTests} awaiting manual grading`
                : "All evaluated",
            icon: ClipboardCheckIcon,
            color: "text-emerald-600 bg-emerald-50",
          },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {label}
              </span>
              <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ${color}`}>
                <Icon className="w-5 h-5" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900">{value}</p>
            <p className="mt-1 text-xs text-slate-500">{sub}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading your analytics...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">Recent Test Results</h2>
              <Link
                to="/results"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
              >
                <span>View All</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>

            {overview?.recentResults?.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {overview.recentResults.map((r) => (
                  <Link
                    key={r.resultId}
                    to={`/results/${r.resultId}`}
                    className="flex items-center justify-between py-3 hover:bg-slate-50 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{r.testTitle}</p>
                      <p className="text-xs text-slate-500">
                        {formatDateIST(r.evaluatedAt)} • Accuracy {r.accuracyPercent}%
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-[#0B1A4A]">
                        {r.obtainedMarks} / {r.totalMarks}
                      </p>
                      {r.pendingManualCount > 0 ? (
                        <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          {r.pendingManualCount} pending check
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-600">
                          +{r.pointsAwarded} pts
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                <p className="text-sm text-slate-600">You haven&apos;t taken a test yet.</p>
                <Link
                  to="/practice"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <PlayIcon className="w-3.5 h-3.5" />
                  <span>Generate Your First Test</span>
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 mb-3">Subject Accuracy</h2>
              {overview?.subjectPerformance?.length > 0 ? (
                <div className="space-y-3">
                  {overview.subjectPerformance.map((s) => (
                    <div key={s.subjectId}>
                      <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                        <span>{s.subjectName}</span>
                        <span>{s.accuracyPercent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, s.accuracyPercent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Complete an academic test to unlock subject accuracy insights.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 mb-2">
                  <AlertTriangleIcon className="w-4 h-4 text-amber-600" />
                  <span>Topics to Revise</span>
                </h3>
                {overview?.weakTopics?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {overview.weakTopics.map((t) => (
                      <span
                        key={t.topicSlug}
                        className="rounded-full bg-red-50 border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700"
                      >
                        {t.topicSlug} ({t.accuracyPercent}%)
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No weak topics flagged yet.</p>
                )}
              </div>

              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 mb-2">
                  <CheckCircleIcon className="w-4 h-4 text-emerald-600" />
                  <span>Strong Topics</span>
                </h3>
                {overview?.strongTopics?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {overview.strongTopics.map((t) => (
                      <span
                        key={t.topicSlug}
                        className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700"
                      >
                        {t.topicSlug} ({t.accuracyPercent}%)
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Keep practicing to build strong topics.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
