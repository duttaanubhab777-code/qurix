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
import { formatDateIST, formatDuration, prettifySlug } from "../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Skeleton,
  EmptyState,
  ErrorState,
  ProgressBar,
  ProgressRing,
  MascotBanner,
} from "../../components/ui/index.js";
import {
  TrophyIcon,
  ChartBarIcon,
  PlayIcon,
  ShieldCheckIcon,
  ArrowRightIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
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
    badge: "15 Q",
    to: "/practice",
    state: { preset: "OBJECTIVE", count: 15, domain: "ACADEMIC", tab: "custom" },
  },
  {
    key: "pyq",
    title: "PYQ Power Set",
    desc: "Previous year questions only",
    badge: "20 Q",
    to: "/practice",
    state: { preset: "OBJECTIVE", count: 20, domain: "ACADEMIC", isPyq: true, tab: "custom" },
  },
  {
    key: "fun",
    title: "Quick Fun Quiz",
    desc: "Earn up to 100 pts/day",
    badge: "10 Q",
    to: "/practice",
    state: { count: 10, domain: "NON_ACADEMIC", tab: "custom" },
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
  const streak = gam.currentStreak || 0;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Mascot Greeting Banner (matches 03-Dashboard) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <MascotBanner>
          <span>
            {getGreeting()}, <strong className="font-extrabold">{firstName}</strong>!{" "}
            {streak > 0 ? (
              <>
                Keep your <strong className="font-extrabold">{streak} day streak</strong> going.
              </>
            ) : (
              "Ready to start a new practice streak today?"
            )}
          </span>
        </MascotBanner>

        <Link to="/practice">
          <Button variant="primary" size="md" leftIcon={<PlayIcon className="h-4 w-4" />}>
            Start New Test
          </Button>
        </Link>
      </div>

      {/* 4 Pastel Bento KPI Cards (Butter / Sky / Gold / Coral) */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="space-y-3">
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-4 w-24" />
            </Card>
          ))}
        </div>
      ) : (
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {/* Card 1: Current XP / Points (Butter) */}
          <div className="qx-card-butter flex flex-col justify-between p-4 sm:p-5 min-h-[126px]">
            <div>
              <p className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-fg">
                {(gam.totalPoints || 0).toLocaleString()}
              </p>
              <p className="mt-0.5 text-xs sm:text-sm font-medium text-fg-muted">
                Current XP
              </p>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-fg-muted">
                Acad {gam.academicPoints || 0} · Fun {gam.nonAcademicPoints || 0}
              </span>
              <span className="qx-kpi-icon-circle">
                <TrophyIcon className="h-5 w-5" />
              </span>
            </div>
          </div>

          {/* Card 2: Level (Sky) */}
          <div className="qx-card-sky flex flex-col justify-between p-4 sm:p-5 min-h-[126px]">
            <div>
              <p className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-fg">
                Level {gam.level || 1}
              </p>
              <p className="mt-0.5 text-xs sm:text-sm font-medium text-fg-muted">
                Your level
              </p>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-fg-muted">Scholar</span>
              <span className="qx-kpi-icon-circle">
                <ShieldCheckIcon className="h-5 w-5" />
              </span>
            </div>
          </div>

          {/* Card 3: Streak (Gold) */}
          <div className="qx-card-gold flex flex-col justify-between p-4 sm:p-5 min-h-[126px]">
            <div>
              <p className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-fg">
                {streak} {streak === 1 ? "day" : "days"}
              </p>
              <p className="mt-0.5 text-xs sm:text-sm font-medium text-fg-muted">
                Streak
              </p>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-fg-muted">
                Best: {gam.longestStreak || 0}d
              </span>
              <span className="qx-kpi-icon-circle">
                <PlayIcon className="h-5 w-5" />
              </span>
            </div>
          </div>

          {/* Card 4: Tests Completed (Coral) */}
          <div className="qx-card-coral flex flex-col justify-between p-4 sm:p-5 min-h-[126px]">
            <div>
              <p className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-fg">
                {summary.totalTests}
              </p>
              <p className="mt-0.5 text-xs sm:text-sm font-medium text-fg-muted">
                Tests taken
              </p>
            </div>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span className="text-[11px] font-medium text-fg-muted">
                {summary.pendingManualTests > 0
                  ? `${summary.pendingManualTests} pending`
                  : `Avg ${summary.avgPercentage}%`}
              </span>
              <span className="qx-kpi-icon-circle">
                <ChartBarIcon className="h-5 w-5" />
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Personalisation Bar */}
      <PreferenceBar
        classLevels={profile.classLevels}
        curriculumProfile={profile.curriculumProfile}
        boardLabel={profile.curriculumProfile?.board?.shortName || profile.curriculumProfile?.board?.code || ""}
        sessionLabel={profile.curriculumProfile?.academicSession?.name || ""}
        examId={profile.targetExams?.[0]?._id || ""}
        examName={profile.targetExams?.map((e) => e.name).filter(Boolean).join(", ") || ""}
        language={profile.language}
        exams={profile.allExams}
        onSaveDefault={(patch) => profile.setPreferences(patch)}
      />

      {loadError && (
        <ErrorState
          title="Could not load dashboard"
          description={loadError}
          onRetry={loadDashboard}
        />
      )}

      {/* Active / Resume Test Cards ("Continue where you left off") */}
      {activeAttempts.length > 0 && (
        <section aria-label="Tests in progress" className="space-y-3">
          {activeAttempts.map((a) => {
            const pct =
              a.totalQuestions > 0
                ? Math.round((a.answeredCount / a.totalQuestions) * 100)
                : 0;
            return (
              <Card key={a.attemptId}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-extrabold text-fg">
                        Continue where you left off
                      </h2>
                      <Badge tone="warning">
                        <ClockIcon className="h-3.5 w-3.5" />
                        {formatDuration(a.remainingSec)} left
                      </Badge>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-sm font-medium text-fg">
                        <span className="truncate">{a.testTitle}</span>
                        <span className="font-bold">{pct}%</span>
                      </div>
                      <ProgressBar value={pct} max={100} tone="primary" />
                      <p className="text-xs text-fg-muted">
                        Answered {a.answeredCount} / {a.totalQuestions} questions · {a.totalMarks} Marks
                      </p>
                    </div>
                  </div>
                  <Link to={`/test/${a.attemptId}`}>
                    <Button variant="primary" size="md" leftIcon={<PlayIcon className="h-4 w-4" />}>
                      Resume Test
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </section>
      )}

      {/* Recommended Blueprints */}
      {recommendations.blueprints?.length > 0 && (
        <section aria-label="Recommended for you" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold text-fg">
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
                className={`qx-card p-4 transition-transform hover:-translate-y-0.5 ${recommendations.blueprints.length === 1 ? "w-full sm:max-w-md" : "w-64 sm:w-72 shrink-0"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="info">{bp.examId?.name || bp.code}</Badge>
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

      {/* Today's Challenge + Accuracy Donut + Subject Accuracy Bento */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Today's Challenge & Quick Presets (Butter Card) */}
        <div className="qx-card-butter lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-extrabold text-fg">
              Today&apos;s challenge
            </h2>
            <p className="mt-1 text-xs text-fg-muted">
              Pick a quick sprint or jump straight into practice
            </p>
            <div className="mt-4 space-y-2.5">
              {QUICK_PRESETS.map((p) => (
                <Link key={p.key} to={p.to} state={p.state} className="qx-pill-row">
                  <span className="min-w-0 truncate font-medium">{p.title}</span>
                  <span className="shrink-0 font-extrabold">{p.badge}</span>
                </Link>
              ))}
            </div>
          </div>
          <div>
            <Link to="/practice">
              <Button variant="primary" size="md" leftIcon={<PlayIcon className="h-4 w-4" />}>
                Play
              </Button>
            </Link>
          </div>
        </div>

        {/* Accuracy Donut Card */}
        <Card className="lg:col-span-3 flex flex-col items-center justify-between text-center">
          <div className="w-full text-left">
            <h2 className="font-display text-base font-extrabold text-fg">Accuracy</h2>
          </div>
          <div className="my-4">
            <ProgressRing
              value={Number(summary.avgAccuracy) || 0}
              size={124}
              strokeWidth={14}
              tone="primary"
              label={`${Math.round(Number(summary.avgAccuracy) || 0)}%`}
            />
          </div>
          <p className="text-xs font-medium text-fg-muted">
            Avg score: <strong className="text-fg">{summary.avgPercentage}%</strong>
          </p>
        </Card>

        {/* Subject Accuracy Card */}
        <Card className="lg:col-span-4 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-extrabold text-fg mb-4">
              Subject accuracy
            </h2>
            {overview?.subjectPerformance?.length > 0 ? (
              <div className="space-y-3.5">
                {overview.subjectPerformance.map((s) => (
                  <div key={s.subjectId} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold text-fg">
                      <span>{s.subjectName}</span>
                      <span>{s.accuracyPercent}%</span>
                    </div>
                    <ProgressBar
                      value={Number(s.accuracyPercent) || 0}
                      max={100}
                      tone="primary"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-fg-muted">
                Complete an academic test to unlock subject accuracy insights.
              </p>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--ink-divider)]">
            <Link to="/results" className="text-xs font-bold text-primary hover:underline">
              View detailed analytics →
            </Link>
          </div>
        </Card>
      </div>

      <ScoreTrend results={overview?.recentResults} />

      {/* Recent Results + Topics to Revise / Strong Topics */}
      {loading ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7 space-y-3">
            <Skeleton className="h-5 w-40" />
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-12 w-full rounded-full" />
            ))}
          </Card>
          <Card className="lg:col-span-5 space-y-3">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-24 w-full" />
          </Card>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Recent Test Results (Pill Rows) */}
          <Card className="lg:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold text-fg">Recent Test Results</h2>
              <Link
                to="/results"
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                <span>View All</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>

            {overview?.recentResults?.length > 0 ? (
              <div className="space-y-2.5">
                {overview.recentResults.map((r) => (
                  <Link
                    key={r.resultId}
                    to={`/results/${r.resultId}`}
                    className="qx-pill-row"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-fg">{r.testTitle}</p>
                      <p className="text-xs text-fg-muted">
                        {formatDateIST(r.evaluatedAt)} · Accuracy {r.accuracyPercent}%
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-extrabold text-fg">
                        {r.obtainedMarks} / {r.totalMarks}
                      </p>
                      {r.pendingManualCount > 0 ? (
                        <Badge tone="warning" className="mt-0.5 text-[10px]">
                          {r.pendingManualCount} pending check
                        </Badge>
                      ) : (
                        <span className="text-xs font-bold text-success">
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

          {/* Weak & Strong Topics */}
          <Card className="lg:col-span-5 space-y-5">
            <div>
              <h3 className="mb-2.5 flex items-center gap-1.5 font-display text-sm font-extrabold text-fg">
                <AlertTriangleIcon className="h-4 w-4 text-warning" />
                <span>Topics to Revise</span>
              </h3>
              {overview?.weakTopics?.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {overview.weakTopics.map((topic) => (
                    <Link
                      key={topic.topicSlug}
                      to="/practice"
                      state={{ tab: "custom", domain: "ACADEMIC" }}
                    >
                      <Badge tone="danger" className="hover:brightness-95 transition-all">
                        {prettifySlug(topic.topicSlug)} ({topic.accuracyPercent}%)
                      </Badge>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-fg-muted">No weak topics flagged yet.</p>
              )}
            </div>

            <div className="border-t border-[var(--ink-divider)] pt-4">
              <h3 className="mb-2.5 flex items-center gap-1.5 font-display text-sm font-extrabold text-fg">
                <CheckCircleIcon className="h-4 w-4 text-success" />
                <span>Strong Topics</span>
              </h3>
              {overview?.strongTopics?.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {overview.strongTopics.map((topic) => (
                    <Badge key={topic.topicSlug} tone="success">
                      {prettifySlug(topic.topicSlug)} ({topic.accuracyPercent}%)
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
      )}
    </div>
  );
}
