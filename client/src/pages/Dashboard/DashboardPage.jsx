import { useCallback } from "react";
import { useCachedQuery } from "../../utils/queryCache.js";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { resultApi } from "../../services/result.api.js";
import { testApi } from "../../services/test.api.js";
import { userApi } from "../../services/user.api.js";
import { useStudentProfile } from "../../hooks/useStudentProfile.js";
import PreferenceBar from "../../components/ui/PreferenceBar.jsx";
import { useT } from "../../i18n/useT.js";
import { formatDateIST, formatDuration, getErrorMessage, prettifySlug } from "../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorState,
  ProgressBar,
  ProgressRing,
} from "../../components/ui/index.js";
import {
  TrophyIcon,
  FlameIcon,
  ChartBarIcon,
  ClipboardCheckIcon,
  PlayIcon,
  ArrowRightIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
  SparklesIcon,
  ClockIcon,
} from "../../components/ui/Icons.jsx";
import "../../styles/DashboardPage.css";
import ScoreTrend from "./ScoreTrend.jsx";

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const QUICK_PRESETS = [
  {
    key: "sprint",
    title: "15-Q Objective Sprint",
    desc: "Fast MCQ & numerical drill",
    to: "/practice",
    state: { preset: "OBJECTIVE", count: 15, domain: "ACADEMIC", tab: "custom" },
    tone: "primary",
  },
  {
    key: "pyq",
    title: "PYQ Power Set",
    desc: "Previous year questions only",
    to: "/practice",
    state: { preset: "OBJECTIVE", count: 20, domain: "ACADEMIC", isPyq: true, tab: "custom" },
    tone: "warning",
  },
  {
    key: "fun",
    title: "Quick Fun Quiz",
    desc: "Earn up to 100 pts/day",
    to: "/practice",
    state: { count: 10, domain: "NON_ACADEMIC", tab: "custom" },
    tone: "success",
  },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const profile = useStudentProfile();
  const { t } = useT(profile.language);
  const fetchDashboard = useCallback(async () => {
    const [ovRes, activeRes, recRes] = await Promise.all([
      resultApi.getOverview(),
      testApi.listActiveAttempts().catch(() => ({ data: { activeAttempts: [] } })),
      userApi.getRecommendations?.().catch(() => ({ data: { blueprints: [], weakChapters: [] } })) ||
        Promise.resolve({ data: { blueprints: [], weakChapters: [] } }),
    ]);
    return {
      overview: ovRes.data,
      activeAttempts: activeRes?.data?.activeAttempts || [],
      recommendations: recRes?.data || { blueprints: [], weakChapters: [] },
    };
  }, []);

  const {
    data: dashData,
    loading,
    error: loadError,
    refetch: loadDashboard,
  } = useCachedQuery("dashboard:overview", fetchDashboard, {
    staleTime: 30000,
    fallbackError: "Could not load dashboard analytics",
  });

  const overview = dashData?.overview || null;
  const activeAttempts = dashData?.activeAttempts || [];
  const recommendations = dashData?.recommendations || { blueprints: [], weakChapters: [] };

  const gam = overview?.gamification || user?.gamification || {};
  const summary = overview?.summary || {
    totalTests: 0,
    avgAccuracy: 0,
    avgPercentage: 0,
    pendingManualTests: 0,
  };
  const firstName = (user?.fullName || "Scholar").trim().split(/\s+/)[0];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Hero Greeting + Streak */}
      <section className="q-hero animate-fade-up rounded-3xl p-6 sm:p-8">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                <TrophyIcon className="h-3.5 w-3.5" />
                Level {gam.level || 1} Scholar
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold text-orange-200">
                <FlameIcon className="h-3.5 w-3.5 text-amber-400" />
                {gam.currentStreak || 0} day streak
              </span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {getGreeting()}, {firstName}
            </h1>
            <p className="max-w-xl text-sm text-white/85">
              {profile.personaConfig?.heroSubtitle?.[profile.language] ||
                "Keep your daily streak alive and target your weak topics to climb the leaderboard."}
            </p>
          </div>
          <Link to="/practice">
            <Button
              variant="secondary"
              size="md"
              className="!bg-amber-400 !text-slate-950 !border-amber-400 hover:!bg-amber-300 font-extrabold shadow-[0_10px_24px_-8px_rgb(245_158_11/0.7)]"
              leftIcon={<PlayIcon className="h-4 w-4" />}
            >
              Start New Test
            </Button>
          </Link>
        </div>
      </section>

      {/* Personalisation Bar (one-tap Change) */}
      <PreferenceBar
        classLevels={profile.classLevels}
        examId={profile.targetExams?.[0]?._id || ""}
        examName={profile.targetExams?.map((e) => e.name).filter(Boolean).join(", ") || ""}
        language={profile.language}
        exams={profile.allExams}
        onSaveDefault={(patch) => profile.setPreferences(patch)}
      />

      {/* Recommended for you */}
      {recommendations.blueprints?.length > 0 && (
        <section aria-label="Recommended for you" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-fg-muted">
              {t("dashboard.recommended")}
            </h2>
            <Link to="/practice" className="text-xs font-bold text-primary hover:underline">
              {t("practice.allExams")} →
            </Link>
          </div>
          <div className="snap-carousel no-scrollbar">
            {recommendations.blueprints.map((bp) => (
              <Link
                key={bp._id}
                to="/practice"
                state={{ blueprintId: bp._id, tab: "blueprints" }}
                className="w-64 sm:w-72 rounded-2xl border border-border bg-surface p-4 shadow-xs transition hover:border-primary/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="primary">{bp.examId?.name || bp.code}</Badge>
                  {bp.classLevels?.length > 0 && (
                    <span className="text-[11px] font-bold text-fg-muted">
                      Class {bp.classLevels.join("/")}
                    </span>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-bold text-fg">{bp.title}</p>
                <p className="mt-1 text-xs text-fg-muted">
                  {bp.totalMarks} marks · {Math.round((bp.durationSeconds || 0) / 60)} min
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {loadError && (
        <ErrorState
          title="Could not load dashboard"
          description={loadError}
          onRetry={loadDashboard}
        />
      )}

      {/* Active / Resume Test Cards (C1) */}
      {activeAttempts.length > 0 && (
        <section aria-label="Tests in progress" className="space-y-3">
          {activeAttempts.map((a) => {
            const pct =
              a.totalQuestions > 0
                ? Math.round((a.answeredCount / a.totalQuestions) * 100)
                : 0;
            return (
              <Card
                key={a.attemptId}
                className="border-warning/40 bg-warning-soft/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="warning">
                        <ClockIcon className="h-3.5 w-3.5" />
                        In Progress • {formatDuration(a.remainingSec)} left
                      </Badge>
                      <span className="text-xs font-semibold text-fg-muted">
                        {a.totalMarks} Marks
                      </span>
                    </div>
                    <h2 className="truncate text-base font-bold text-fg">
                      {a.testTitle}
                    </h2>
                    <div className="max-w-sm space-y-1">
                      <div className="flex justify-between text-xs text-fg-muted">
                        <span>
                          Answered {a.answeredCount} / {a.totalQuestions} questions
                        </span>
                        <span className="font-semibold text-fg">{pct}%</span>
                      </div>
                      <ProgressBar value={pct} max={100} tone="warning" />
                    </div>
                  </div>
                  <Link to={`/test/${a.attemptId}`}>
                    <Button
                      variant="primary"
                      size="md"
                      leftIcon={<PlayIcon className="h-4 w-4" />}
                    >
                      Resume Test
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {/* KPI Strip with Rings */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-3 w-36" />
            </Card>
          ))}
        </div>
      ) : (
        <section className="qx-kpis grid grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4">
          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                Total Points
              </p>
              <p className="mt-2 text-2xl font-extrabold text-fg">
                {gam.totalPoints || 0}
              </p>
              <p className="mt-1 text-xs text-fg-muted">
                Academic: {gam.academicPoints || 0} • Fun: {gam.nonAcademicPoints || 0}
              </p>
            </div>
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-warning-soft text-warning">
              <TrophyIcon className="h-5 w-5" />
            </span>
          </Card>

          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                Daily Streak
              </p>
              <p className="mt-2 text-2xl font-extrabold text-fg">
                {gam.currentStreak || 0} <span className="text-sm font-semibold text-fg-muted">days</span>
              </p>
              <p className="mt-1 text-xs text-fg-muted">
                Longest: {gam.longestStreak || 0} days
              </p>
            </div>
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-warning-soft text-warning">
              <FlameIcon className="h-5 w-5" />
            </span>
          </Card>

          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                Avg Accuracy
              </p>
              <p className="mt-2 text-2xl font-extrabold text-fg">
                {summary.avgAccuracy}%
              </p>
              <p className="mt-1 text-xs text-fg-muted">
                Avg Score: {summary.avgPercentage}%
              </p>
            </div>
            <ProgressRing
              value={Number(summary.avgAccuracy) || 0}
              size={58}
              strokeWidth={6}
              tone="primary"
              label={`${Math.round(Number(summary.avgAccuracy) || 0)}%`}
            />
          </Card>

          <Card className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                Tests Completed
              </p>
              <p className="mt-2 text-2xl font-extrabold text-fg">
                {summary.totalTests}
              </p>
              <p className="mt-1 text-xs text-fg-muted">
                {summary.pendingManualTests > 0
                  ? `${summary.pendingManualTests} awaiting grading`
                  : "All evaluated"}
              </p>
            </div>
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-success-soft text-success">
              <ClipboardCheckIcon className="h-5 w-5" />
            </span>
          </Card>
        </section>
      )}

      <ScoreTrend results={overview?.recentResults} />

      {/* Quick-Start Practice Presets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-fg-muted">
            Quick-Start Practice
          </h2>
          <Link
            to="/practice"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <span>All Blueprints</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {QUICK_PRESETS.map((p) => (
            <Link key={p.key} to={p.to} state={p.state} className="group block">
              <Card className="h-full transition-colors group-hover:border-primary/50">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-fg group-hover:text-primary transition-colors">
                      {p.title}
                    </p>
                    <p className="mt-0.5 text-xs text-fg-muted">{p.desc}</p>
                  </div>
                  <Badge tone={p.tone}>
                    <SparklesIcon className="h-3.5 w-3.5" />
                  </Badge>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* Main Content Grid */}
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7 space-y-4">
            <Skeleton className="h-5 w-40" />
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-14 w-full" />
            ))}
          </Card>
          <Card className="lg:col-span-5 space-y-4">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Recent Results */}
          <Card className="lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-fg">Recent Test Results</h2>
              <Link
                to="/results"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <span>View All</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>

            {overview?.recentResults?.length > 0 ? (
              <div className="divide-y divide-border">
                {overview.recentResults.map((r) => (
                  <Link
                    key={r.resultId}
                    to={`/results/${r.resultId}`}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg">
                        {r.testTitle}
                      </p>
                      <p className="text-xs text-fg-muted">
                        {formatDateIST(r.evaluatedAt)} • Accuracy {r.accuracyPercent}%
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-fg">
                        {r.obtainedMarks} / {r.totalMarks}
                      </p>
                      {r.pendingManualCount > 0 ? (
                        <Badge tone="warning" className="mt-0.5 text-[10px]">
                          {r.pendingManualCount} pending check
                        </Badge>
                      ) : (
                        <span className="text-xs font-semibold text-success">
                          +{r.pointsAwarded} pts
                        </span>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<ChartBarIcon className="h-7 w-7" />}
                title="No tests taken yet"
                description="Generate your first mock test or fun quiz to unlock analytics."
                action={
                  <Link to="/practice">
                    <Button variant="primary" size="sm" leftIcon={<PlayIcon className="h-3.5 w-3.5" />}>
                      Generate Your First Test
                    </Button>
                  </Link>
                }
              />
            )}
          </Card>

          {/* Subject Accuracy + Weak/Strong Topics */}
          <div className="space-y-6 lg:col-span-5">
            <Card>
              <h2 className="mb-3 text-base font-bold text-fg">Subject Accuracy</h2>
              {overview?.subjectPerformance?.length > 0 ? (
                <div className="space-y-3.5">
                  {overview.subjectPerformance.map((s) => (
                    <div key={s.subjectId} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-fg-muted">
                        <span className="text-fg">{s.subjectName}</span>
                        <span>{s.accuracyPercent}%</span>
                      </div>
                      <ProgressBar
                        value={Number(s.accuracyPercent) || 0}
                        max={100}
                        tone={s.accuracyPercent >= 75 ? "success" : s.accuracyPercent >= 45 ? "primary" : "warning"}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-fg-muted">
                  Complete an academic test to unlock subject accuracy insights.
                </p>
              )}
            </Card>

            <Card className="space-y-4">
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-fg">
                  <AlertTriangleIcon className="h-4 w-4 text-warning" />
                  <span>Topics to Revise</span>
                </h3>
                {overview?.weakTopics?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {overview.weakTopics.map((t) => (
                      <Link
                        key={t.topicSlug}
                        to="/practice"
                        state={{ tab: "custom", domain: "ACADEMIC" }}
                      >
                        <Badge tone="danger" className="hover:opacity-85 transition-opacity">
                          {prettifySlug(t.topicSlug)} ({t.accuracyPercent}%)
                        </Badge>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-fg-muted">No weak topics flagged yet.</p>
                )}
              </div>

              <div className="border-t border-border pt-4">
                <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-fg">
                  <CheckCircleIcon className="h-4 w-4 text-success" />
                  <span>Strong Topics</span>
                </h3>
                {overview?.strongTopics?.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {overview.strongTopics.map((t) => (
                      <Badge key={t.topicSlug} tone="success">
                        {prettifySlug(t.topicSlug)} ({t.accuracyPercent}%)
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-fg-muted">
                    Keep practicing to build strong topics.
                  </p>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
