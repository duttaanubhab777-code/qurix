import { useCallback } from "react";
import { useCachedQuery } from "../../../utils/queryCache.js";
import { Link } from "react-router-dom";
import { adminApi } from "../../../services/admin.api.js";
import { getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Skeleton,
  ErrorState,
} from "../../../components/ui/index.js";

/**
 * Pure inline SVG 14-day sparkline — zero external charting library (§5.1).
 */
function Sparkline({ data = [], colorClass = "text-primary", label = "" }) {
  const values = data.map((d) => Number(typeof d === "number" ? d : d?.count ?? 0));
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const w = 160;
  const h = 44;
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const points = values
    .map((v, i) => {
      const x = Math.round(i * step * 10) / 10;
      const y = Math.round((h - 4 - (v / max) * (h - 10)) * 10) / 10;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-fg-muted">{label}</span>
        <span className="text-sm font-extrabold text-fg">{total} (14d)</span>
      </div>
      {values.length > 1 ? (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className={`h-11 w-full overflow-visible ${colorClass}`}
          role="img"
          aria-label={`${label}: ${total} in last 14 days`}
        >
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
        </svg>
      ) : (
        <div className="h-11 rounded-xl bg-surface-2" />
      )}
    </div>
  );
}

export default function AdminOverviewPage() {
  const fetchAdminOverview = useCallback(async () => {
    const [ovRes, stRes] = await Promise.all([
      adminApi.getOverview(),
      adminApi.getStats().catch(() => ({ data: null })),
    ]);
    return {
      overview: ovRes?.data || null,
      stats: stRes?.data || null,
    };
  }, []);

  const {
    data: adminData,
    loading,
    error,
    refetch: loadData,
  } = useCachedQuery("admin:overview", fetchAdminOverview, {
    staleTime: 30000,
    fallbackError: "Could not load console overview",
  });

  const overview = adminData?.overview || null;
  const stats = adminData?.stats || null;

  const counts = overview?.counts || stats?.kpis || {};
  const series = stats?.series || {};

  const attentionItems = [
    {
      label: "Pending Question Reviews",
      count: counts.pendingQuestions ?? counts.pendingReviews ?? 0,
      to: "/admin/studio?tab=review",
      tone: "warning",
    },
    {
      label: "Pending Manual Grading",
      count: counts.pendingGrading ?? counts.pendingManualAttempts ?? 0,
      to: "/admin/studio?tab=grading",
      tone: "info",
    },
    {
      label: "Suspended Accounts",
      count: counts.suspendedUsers ?? 0,
      to: "/admin/users",
      tone: "danger",
    },
  ];

  const next = attentionItems.find((item) => item.count > 0);
  const trends = [
    ["Signups", series.signups],
    ["Attempts", series.attempts],
    ["Questions", series.questions],
  ].flatMap(([name, data = []]) => {
    const sum = (list) => list.reduce((n, d) => n + Number(typeof d === "number" ? d : d?.count ?? 0), 0);
    const before = sum(data.slice(-14, -7));
    if (data.length < 14 || !before) return [];
    const pct = Math.round(((sum(data.slice(-7)) - before) / before) * 100);
    return [`${name} ${pct >= 0 ? "up" : "down"} ${Math.abs(pct)}% on last week`];
  });

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
            Console Overview
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Platform health, 14-day activity trends, and items needing staff review.
          </p>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Could not load overview"
          description={error}
          onRetry={loadData}
        />
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-20" />
            </Card>
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-base font-bold text-fg">Needs Attention</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {attentionItems.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`flex items-center gap-4 rounded-2xl border p-4 transition-colors hover:border-primary sm:flex-col sm:items-start sm:gap-2 ${
                    item.count > 0 ? "border-warning bg-warning-soft" : "border-line bg-surface"
                  }`}
                >
                  <span className="min-w-12 font-display text-4xl font-extrabold text-fg">{item.count}</span>
                  <span className="text-sm font-semibold text-fg">{item.label}</span>
                </Link>
              ))}
            </div>
          </section>

          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line lg:grid-cols-4">
            {[
              ["Total Users", counts.totalUsers ?? counts.users ?? 0],
              ["Questions in Bank", counts.totalQuestions ?? counts.questions ?? 0],
              ["Test Attempts", counts.totalAttempts ?? counts.attempts ?? 0],
              ["Suspended", counts.suspendedUsers ?? 0],
            ].map(([label, value]) => (
              <div key={label} className="bg-surface p-4 sm:p-5">
                <dt className="text-xs font-semibold text-fg-muted">{label}</dt>
                <dd className="mt-1 font-display text-3xl font-extrabold text-fg sm:text-4xl">{value}</dd>
              </div>
            ))}
          </dl>

          {/* 14-Day Inline SVG Sparklines */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <Sparkline
                label="New Signups"
                data={series.signups || []}
                colorClass="text-primary"
              />
            </Card>
            <Card>
              <Sparkline
                label="Test Attempts"
                data={series.attempts || []}
                colorClass="text-success"
              />
            </Card>
            <Card>
              <Sparkline
                label="Questions Added"
                data={series.questions || []}
                colorClass="text-warning"
              />
            </Card>
          </div>

        </>
      )}
    </div>
  );
}
