import { useCallback } from "react";
import { useCachedQuery } from "../../../utils/queryCache.js";
import { Link } from "react-router-dom";
import { adminApi } from "../../../services/admin.api.js";
import {
  Card,
  Skeleton,
  ErrorState,
} from "../../../components/ui/index.js";
import {
  ShieldCheckIcon,
  BookOpenIcon,
  SlidersIcon,
} from "../../../components/ui/Icons.jsx";

/** 14-day orange bar chart matching 11-Admin-Overview. */
function TrendChart({ data = [], label = "" }) {
  const values = data.map((d) => Number(typeof d === "number" ? d : d?.count ?? 0));
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-display text-sm font-extrabold text-fg">{label}</span>
        <span className="text-xs font-bold text-fg-muted">{total} (14d)</span>
      </div>
      <div className="qx-bars" role="img" aria-label={`${label}: ${total} in last 14 days`}>
        {values.map((v, i) => (
          <i
            key={data[i]?.date || i}
            title={`${data[i]?.date || ""}: ${v}`}
            style={{ "--i": i, height: `${Math.max(8, (v / max) * 100)}%` }}
          />
        ))}
      </div>
      {data[0]?.date && (
        <div className="flex justify-between text-xs text-fg-muted">
          <span>{data[0].date.slice(5)}</span>
          <span>{data[data.length - 1].date.slice(5)}</span>
        </div>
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

  const counts = { ...overview?.stats, ...stats?.kpis };
  const series = stats?.series || {};

  const attentionItems = [
    {
      label: "Pending Question Reviews",
      count: counts.pendingReviews ?? counts.pendingQuestions ?? 0,
      to: "/admin/studio?tab=review",
    },
    {
      label: "Pending Manual Grading",
      count: counts.pendingManualGrading ?? counts.pendingGrading ?? 0,
      to: "/admin/studio?tab=grading",
    },
    {
      label: "Suspended Accounts",
      count: counts.suspendedUsers ?? 0,
      to: "/admin/users",
    },
  ];

  const kpiCards = [
    {
      label: "Total Users",
      value: counts.totalUsers ?? counts.users ?? 0,
      cardClass: "qx-card-butter",
      Icon: ShieldCheckIcon,
    },
    {
      label: "Questions in Bank",
      value: counts.totalQuestions ?? counts.questions ?? 0,
      cardClass: "qx-card-sky",
      Icon: BookOpenIcon,
    },
    {
      label: "Test Attempts",
      value: counts.totalAttempts ?? counts.attempts ?? 0,
      cardClass: "qx-card-gold",
      Icon: ShieldCheckIcon,
    },
    {
      label: "To review",
      value: counts.pendingReviews ?? counts.pendingQuestions ?? counts.suspendedUsers ?? 0,
      cardClass: "qx-card-coral",
      Icon: SlidersIcon,
    },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      {error && (
        <ErrorState
          title="Could not load overview"
          description={error}
          onRetry={loadData}
        />
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="space-y-2">
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-4 w-24" />
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* 4 Pastel KPI Cards matching 11-Admin-Overview */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            {kpiCards.map(({ label, value, cardClass, Icon }) => (
              <div key={label} className={`${cardClass} flex flex-col justify-between p-4 sm:p-5 min-h-[124px]`}>
                <div>
                  <p className="font-display text-3xl font-extrabold text-fg">{value}</p>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium text-fg-muted">{label}</p>
                </div>
                <div className="mt-3 flex justify-end">
                  <span className="qx-kpi-icon-circle">
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
              </div>
            ))}
          </section>

          {/* Main 2-column Bento: Signups 14d Bar Chart + Needs Attention Butter Card */}
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <TrendChart label="New Signups, last 14 days" data={series.signups || []} />
            </Card>

            <section className="qx-card-butter lg:col-span-4 p-5 sm:p-6">
              <h2 className="font-display text-base font-extrabold text-fg mb-4">
                Needs Attention
              </h2>
              <div className="space-y-2.5">
                {attentionItems.map((item) => (
                  <Link key={item.label} to={item.to} className="qx-pill-row">
                    <span className="truncate font-medium text-fg">{item.label}</span>
                    <span className="shrink-0 font-display font-extrabold text-fg">
                      {item.count}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          </div>

          {/* Secondary 14-day Trend Charts */}
          <div className="grid gap-5 md:grid-cols-2">
            <Card>
              <TrendChart label="Test Attempts" data={series.attempts || []} />
            </Card>
            <Card>
              <TrendChart label="Questions Added" data={series.questions || []} />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
