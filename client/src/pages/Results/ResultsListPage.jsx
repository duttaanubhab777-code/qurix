import { useEffect, useCallback, useState } from "react";
import { useCachedQuery } from "../../utils/queryCache.js";
import { Link, useLocation } from "react-router-dom";
import { resultApi } from "../../services/result.api.js";
import { formatDateIST, getErrorMessage } from "../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Tabs,
  Skeleton,
  EmptyState,
  ErrorState,
  ProgressRing,
} from "../../components/ui/index.js";
import {
  ClipboardCheckIcon,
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

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
            My Test Results
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Review detailed scorecards, subject analytics, and immediate model solutions.
          </p>
        </div>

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
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="space-y-3">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ))}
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
        <section className="qx-summary" aria-label="Summary of listed results">
          <div>
            <strong>
              {Math.round(items.reduce((n, r) => n + (Number(r.percentage) || 0), 0) / items.length)}%
            </strong>
            average score across the {items.length} results listed
          </div>
          <div className="qx-bars" aria-hidden="true">
            {[...items].reverse().map((r, i) => (
              <i key={r._id} style={{ "--i": i, height: `${Math.max(0, Math.min(100, Number(r.percentage) || 0))}%` }} />
            ))}
          </div>
        </section>
        <div className="qx-results grid gap-4 sm:grid-cols-2">
          {items.map((item) => {
            const pct = Math.max(0, Math.min(100, Math.round(Number(item.percentage) || 0)));
            return (
              <Link key={item._id} to={`/results/${item._id}`} className="group block" data-band={pct >= 75 ? "high" : pct >= 45 ? "mid" : "low"}>
                <Card className="flex h-full flex-col justify-between transition-all group-hover:border-primary/50 group-hover:shadow-md">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={item.domain === "NON_ACADEMIC" ? "warning" : "primary"}>
                          {item.domain === "NON_ACADEMIC" ? "Fun Quiz" : "Academic"}
                        </Badge>
                        {item.pendingManualCount > 0 && (
                          <Badge tone="warning">
                            <ClockIcon className="h-3.5 w-3.5" />
                            {item.pendingManualCount} Pending
                          </Badge>
                        )}
                      </div>

                      <h2 className="mt-2.5 truncate text-base font-bold text-fg group-hover:text-primary transition-colors">
                        {item.testId?.title || "Qurix Assessment"}
                      </h2>
                      <p className="mt-1 text-xs text-fg-muted">
                        {formatDateIST(item.evaluatedAt)}
                      </p>
                    </div>

                    <ProgressRing
                      value={pct}
                      size={52}
                      strokeWidth={5}
                      tone={pct >= 75 ? "success" : pct >= 45 ? "primary" : "warning"}
                      label={`${pct}%`}
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-border pt-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <p className="text-[11px] text-fg-muted">Score</p>
                        <p className="text-sm font-extrabold text-fg sm:text-base">
                          {item.obtainedMarks} / {item.totalMarks}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-fg-muted">Accuracy</p>
                        <p className="text-sm font-extrabold text-success sm:text-base">
                          {item.accuracyPercent ?? 0}%
                        </p>
                      </div>
                      {item.pointsAwarded > 0 && (
                        <Badge tone="warning">
                          <SparklesIcon className="h-3.5 w-3.5" />+{item.pointsAwarded} pts
                        </Badge>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
                      <span>View Review</span>
                      <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
        </>
      )}
    </div>
  );
}
