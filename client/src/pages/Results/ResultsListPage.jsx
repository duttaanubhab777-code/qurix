import { useEffect, useCallback, useState } from "react";
import { useCachedQuery } from "../../utils/queryCache.js";
import { Link, useLocation } from "react-router-dom";
import { resultApi } from "../../services/result.api.js";
import { formatDateIST } from "../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Tabs,
  Skeleton,
  EmptyState,
  ErrorState,
} from "../../components/ui/index.js";
import {
  ClipboardCheckIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  TrophyIcon,
  ArrowRightIcon,
  ClockIcon,
  SparklesIcon,
} from "../../components/ui/Icons.jsx";

const DOMAIN_TABS = [
  { value: "", label: "All" },
  { value: "ACADEMIC", label: "Academic" },
  { value: "NON_ACADEMIC", label: "Fun Quizzes" },
];

export default function ResultsListPage() {
  const [domain, setDomain] = useState("");
  const location = useLocation();
  useEffect(() => {
    if (location.state?.domain !== undefined) setDomain(location.state.domain);
  }, [location.key]);

  const fetcher = useCallback(async () => {
    const params = { limit: 30 };
    if (domain) params.domain = domain;
    const res = await resultApi.listMine(params);
    return res?.data?.results || res?.data?.items || [];
  }, [domain]);

  const {
    data: cachedItems,
    loading,
    error,
    refetch: fetchResults,
  } = useCachedQuery(`results:list:${domain || "ALL"}`, fetcher, {
    staleTime: 45000,
    fallbackError: "Could not load results",
  });
  const items = cachedItems || [];

  const avgPct =
    items.length > 0
      ? Math.round(items.reduce((n, r) => n + (Number(r.percentage) || 0), 0) / items.length)
      : 0;
  const bestPct =
    items.length > 0
      ? Math.round(Math.max(...items.map((r) => Number(r.percentage) || 0)))
      : 0;

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-fg-muted">
          Review detailed scorecards, subject analytics, and immediate model solutions.
        </p>

        <Tabs
          options={DOMAIN_TABS}
          value={domain}
          onChange={setDomain}
          className="w-full sm:w-auto"
        />
      </div>

      {error && (
        <ErrorState
          title="Could not load results"
          description={error}
          onRetry={fetchResults}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3.5 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="space-y-3">
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-4 w-28" />
              </Card>
            ))}
          </div>
          <Card className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <Skeleton key={n} className="h-12 w-full rounded-full" />
            ))}
          </Card>
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardCheckIcon className="h-7 w-7" />}
            title="No Results Yet"
            description="Take your first mock test or fun quiz to unlock analytics and leaderboard points."
            action={
              <Link to="/practice">
                <Button variant="primary" size="sm" rightIcon={<ArrowRightIcon className="h-4 w-4" />}>
                  Start Practicing
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          {/* 3 Pastel KPI Cards matching 07-My-Results (Butter / Sky / Gold) */}
          <section className="grid gap-3.5 sm:grid-cols-3" aria-label="Summary of listed results">
            <div className="qx-card-butter flex flex-col justify-between p-5 min-h-[124px]">
              <div>
                <p className="font-display text-3xl font-extrabold text-fg">{avgPct}%</p>
                <p className="mt-0.5 text-sm font-medium text-fg-muted">Average score</p>
              </div>
              <div className="mt-3 flex justify-end">
                <span className="qx-kpi-icon-circle">
                  <ChartBarIcon className="h-5 w-5" />
                </span>
              </div>
            </div>

            <div className="qx-card-sky flex flex-col justify-between p-5 min-h-[124px]">
              <div>
                <p className="font-display text-3xl font-extrabold text-fg">{items.length}</p>
                <p className="mt-0.5 text-sm font-medium text-fg-muted">Tests taken</p>
              </div>
              <div className="mt-3 flex justify-end">
                <span className="qx-kpi-icon-circle">
                  <ShieldCheckIcon className="h-5 w-5" />
                </span>
              </div>
            </div>

            <div className="qx-card-gold flex flex-col justify-between p-5 min-h-[124px]">
              <div>
                <p className="font-display text-3xl font-extrabold text-fg">{bestPct}%</p>
                <p className="mt-0.5 text-sm font-medium text-fg-muted">Best score</p>
              </div>
              <div className="mt-3 flex justify-end">
                <span className="qx-kpi-icon-circle">
                  <TrophyIcon className="h-5 w-5" />
                </span>
              </div>
            </div>
          </section>

          {/* White History Card with Pill Rows */}
          <Card>
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-extrabold text-fg">History</h2>
              <span className="text-xs font-semibold text-fg-muted">
                {items.length} {items.length === 1 ? "attempt" : "attempts"}
              </span>
            </div>

            <div className="space-y-2.5">
              {items.map((item) => {
                const pct = Math.max(0, Math.min(100, Math.round(Number(item.percentage) || 0)));
                return (
                  <Link
                    key={item._id}
                    to={`/results/${item._id}`}
                    className="qx-pill-row group"
                    data-band={pct >= 75 ? "high" : pct >= 45 ? "mid" : "low"}
                  >
                    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="truncate font-bold text-fg group-hover:text-primary transition-colors">
                        {item.testId?.title || "Qurix Assessment"}
                      </span>
                      <span className="text-xs text-fg-muted">
                        · {formatDateIST(item.evaluatedAt)}
                      </span>
                      {item.domain === "NON_ACADEMIC" && (
                        <Badge tone="warning" className="text-[10px]">Fun Quiz</Badge>
                      )}
                      {item.pendingManualCount > 0 && (
                        <Badge tone="warning" className="text-[10px]">
                          <ClockIcon className="h-3 w-3" />
                          {item.pendingManualCount} Pending
                        </Badge>
                      )}
                      {item.pointsAwarded > 0 && (
                        <Badge tone="success" className="text-[10px]">
                          <SparklesIcon className="h-3 w-3" />+{item.pointsAwarded} pts
                        </Badge>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-3">
                      <span className="hidden sm:inline text-xs font-semibold text-fg-muted">
                        {item.obtainedMarks}/{item.totalMarks}
                      </span>
                      <span className="font-display text-sm sm:text-base font-extrabold text-fg">
                        {pct}%
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
