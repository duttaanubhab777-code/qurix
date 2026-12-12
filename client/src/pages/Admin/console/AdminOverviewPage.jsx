import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { adminApi } from "../../../services/admin.api.js";
import { getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Badge,
  Skeleton,
  ErrorState,
} from "../../../components/ui/index.js";
import {
  UserIcon,
  BookOpenIcon,
  ClipboardCheckIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  SparklesIcon,
} from "../../../components/ui/Icons.jsx";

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
  const [overview, setOverview] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(() => {
    setLoading(true);
    setError("");
    Promise.all([
      adminApi.getOverview(),
      adminApi.getStats().catch(() => ({ data: null })),
    ])
      .then(([ovRes, stRes]) => {
        setOverview(ovRes?.data || null);
        setStats(stRes?.data || null);
      })
      .catch((err) => setError(getErrorMessage(err, "Could not load console overview")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = overview?.counts || stats?.kpis || {};
  const series = stats?.series || {};

  const attentionItems = [
    {
      label: "Pending Question Reviews",
      count: counts.pendingQuestions ?? counts.pendingReviews ?? 0,
      to: "/admin/studio",
      tone: "warning",
    },
    {
      label: "Pending Manual Grading",
      count: counts.pendingGrading ?? counts.pendingManualAttempts ?? 0,
      to: "/admin/studio",
      tone: "info",
    },
    {
      label: "Suspended Accounts",
      count: counts.suspendedUsers ?? 0,
      to: "/admin/users",
      tone: "danger",
    },
  ];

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
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Total Users",
                value: counts.totalUsers ?? counts.users ?? 0,
                icon: UserIcon,
                tone: "bg-primary-soft text-primary",
              },
              {
                label: "Questions in Bank",
                value: counts.totalQuestions ?? counts.questions ?? 0,
                icon: BookOpenIcon,
                tone: "bg-success-soft text-success",
              },
              {
                label: "Test Attempts",
                value: counts.totalAttempts ?? counts.attempts ?? 0,
                icon: ClipboardCheckIcon,
                tone: "bg-info-soft text-info",
              },
              {
                label: "Pending Reviews",
                value: counts.pendingQuestions ?? counts.pendingReviews ?? 0,
                icon: AlertTriangleIcon,
                tone: "bg-warning-soft text-warning",
              },
            ].map(({ label, value, icon: Icon, tone }) => (
              <Card key={label} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                    {label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-fg">{value}</p>
                </div>
                <span
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tone}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
              </Card>
            ))}
          </div>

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

          {/* Needs Attention + Quick Links */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7 space-y-3">
              <h2 className="text-base font-bold text-fg">Needs Attention</h2>
              <div className="divide-y divide-border">
                {attentionItems.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="-mx-2 flex items-center justify-between gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2"
                  >
                    <span className="text-sm font-semibold text-fg">{item.label}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone={item.count > 0 ? item.tone : "neutral"}>
                        {item.count}
                      </Badge>
                      <ArrowRightIcon className="h-4 w-4 text-fg-muted" />
                    </div>
                  </Link>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-5 space-y-3">
              <h2 className="flex items-center gap-1.5 text-base font-bold text-fg">
                <SparklesIcon className="h-4 w-4 text-primary" />
                <span>Quick Shortcuts</span>
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { to: "/admin/studio", label: "Question Studio" },
                  { to: "/admin/exams", label: "Exams & Blueprints" },
                  { to: "/admin/passages", label: "Passages" },
                  { to: "/admin/users", label: "Manage Users" },
                  { to: "/admin/audit", label: "Audit Logs" },
                  { to: "/question-bank", label: "Question Bank" },
                ].map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className="flex min-h-11 items-center justify-between rounded-xl border border-border bg-surface-2/60 px-3 py-2 text-xs font-bold text-fg transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <span className="truncate">{link.label}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
