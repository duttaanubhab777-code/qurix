import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useCachedQuery } from "../../utils/queryCache.js";
import { resultApi } from "../../services/result.api.js";
import {
  Card,
  Badge,
  Tabs,
  Avatar,
  Skeleton,
  EmptyState,
  ErrorState,
} from "../../components/ui/index.js";
import Fireworks from "../../components/ui/Fireworks.jsx";
import {
  TrophyIcon,
  FlameIcon,
  SparklesIcon,
  ClockIcon,
  ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";
import "../../styles/LeaderboardPage.css";

const BOARD_OPTIONS = [
  { value: "TOTAL", label: "Overall" },
  { value: "ACADEMIC", label: "Academic" },
  { value: "NON_ACADEMIC", label: "Fun & Trivia" },
  { value: "WEEKLY", label: "This Week" },
];

const SCOPE_OPTIONS = [
  { value: "STAFF", label: "Staff Board" },
  { value: "STUDENT", label: "Student Board" },
];

const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  TEACHER: "Teacher",
  REVIEWER: "Teacher",
};

/**
 * Computes time remaining until next Monday 00:00 IST (UTC+5:30) for C11 weekly reset indicator.
 */
function getNextWeeklyResetIST() {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const day = nowIst.getUTCDay(); // 0=Sun, 1=Mon, ...
  const daysUntilMon = day === 0 ? 1 : 8 - day;
  const nextMonIst = Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate() + daysUntilMon,
    0,
    0,
    0
  );
  const diffMs = Math.max(0, nextMonIst - nowIst.getTime());
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diffMs % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  if (days > 0) return `Resets in ${days}d ${hours}h (Mon 00:00 IST)`;
  return `Resets in ${hours}h (Mon 00:00 IST)`;
}

const motionOff = () =>
  typeof document !== "undefined" && document.documentElement.dataset.motion === "off";

/** Number that counts up smoothly (rAF, 800ms). Instant when motion is off. */
function CountUp({ value = 0, duration = 800 }) {
  const target = Number(value) || 0;
  const [shown, setShown] = useState(motionOff() ? target : 0);

  useEffect(() => {
    if (motionOff() || target === 0) {
      setShown(target);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(target * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return <>{shown}</>;
}

const NOT_RANKED_TEXT = {
  STAFF: "Staff accounts are ranked separately on the Staff Board.",
  OPTED_OUT: "You are hidden from leaderboards in your settings.",
  INACTIVE: "Your account is not active, so it is not ranked.",
  NO_POINTS_THIS_WEEK: "Earn points this week to enter the weekly board.",
};

const TIER = ["lb-gold", "lb-silver", "lb-bronze"];

export default function LeaderboardPage() {
  const auth = useAuth();
  const isStaff = Boolean(
    auth?.isTeacher ||
      auth?.isAdmin ||
      auth?.isSuperAdmin ||
      (auth?.user?.role && auth.user.role !== "STUDENT")
  );

  const [scope, setScope] = useState(() => (isStaff ? "STAFF" : "STUDENT"));
  const [board, setBoard] = useState("TOTAL");
  const location = useLocation();
  useEffect(() => {
    if (location.state?.board) setBoard(location.state.board);
  }, [location.key]);
  const didAutoScope = useRef(isStaff);
  const weeklyResetText = useMemo(() => getNextWeeklyResetIST(), []);
  const fx = useRef(null);
  const podiumRef = useRef(null);
  const celebrated = useRef(new Set());

  // Automatically default staff users to the private Staff Board once auth resolves
  useEffect(() => {
    if (!isStaff) {
      setScope("STUDENT");
      didAutoScope.current = false;
    } else if (!didAutoScope.current) {
      setScope("STAFF");
      didAutoScope.current = true;
    }
  }, [isStaff]);

  const effectiveScope = isStaff ? scope : "STUDENT";
  const isStaffBoard = effectiveScope === "STAFF";

  const fetcher = useCallback(async () => {
    const params = { board, limit: 30 };
    if (isStaffBoard) {
      params.scope = "STAFF";
    }
    const res = await resultApi.getLeaderboard(params);
    return {
      entries: res?.data?.entries || [],
      myRank: res?.data?.myRank || null,
    };
  }, [board, isStaffBoard]);

  const {
    data: boardData,
    loading,
    error,
    refetch: fetchBoard,
  } = useCachedQuery(`leaderboard:${effectiveScope}:${board}`, fetcher, {
    staleTime: 60000,
    fallbackError: "Could not load leaderboard",
  });

  // Defensive de-dupe: one row per user, ranks always follow list order
  const entries = useMemo(() => {
    const seen = new Set();
    return (boardData?.entries || []).filter((e) => {
      if (seen.has(e.userId)) return false;
      seen.add(e.userId);
      return true;
    });
  }, [boardData]);
  const myRank = boardData?.myRank || null;
  const iAmRanked = Boolean(myRank && myRank.rank != null && myRank.ranked !== false);

  const topThree = entries.slice(0, 3);

  const celebrate = useCallback(() => {
    const cards = podiumRef.current?.querySelectorAll("[data-pos]") || [];
    const order = [...cards].sort(
      (a, b) => Number(a.dataset.pos) - Number(b.dataset.pos)
    );
    const points = order.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: Math.max(90, r.top - 30) };
    });
    fx.current?.celebrate(points.length ? points : []);
    if (iAmRanked && myRank.rank === 1) {
      setTimeout(() => fx.current?.confetti(70), 900);
    }
  }, [iAmRanked, myRank]);

  // Auto show once per scope+board per visit, shortly after the podium has risen
  useEffect(() => {
    const key = `${effectiveScope}:${board}`;
    if (loading || entries.length === 0) return undefined;
    if (celebrated.current.has(key)) return undefined;
    celebrated.current.add(key);
    const t = setTimeout(celebrate, 650);
    return () => clearTimeout(t);
  }, [loading, entries.length, effectiveScope, board, celebrate]);

  const handlePodiumTap = (e) => {
    fx.current?.show({ x: e.clientX, y: e.clientY });
    fx.current?.burst(e.clientX, e.clientY);
  };

  return (
    <div className="space-y-6 pb-20 sm:pb-6 animate-fade-up">
      <Fireworks ref={fx} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
              {isStaffBoard ? "Staff Leaderboards" : "Qurix Leaderboards"}
            </h1>
            {isStaffBoard && (
              <Badge tone="primary" className="inline-flex items-center gap-1">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                Staff Only
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-fg-muted">
            {isStaffBoard
              ? "Private staff-only competition across Academic mocks, Fun Quizzes, and weekly sprints — hidden from students."
              : "First-attempt points across Academic mocks, Fun Quizzes (100 pts/day cap), and weekly sprints."}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:items-end">
          {isStaff && (
            <Tabs
              options={SCOPE_OPTIONS}
              value={effectiveScope}
              onChange={setScope}
              className="w-full sm:w-auto"
            />
          )}
          <Tabs
            options={BOARD_OPTIONS}
            value={board}
            onChange={setBoard}
            className="w-full sm:w-auto"
          />
        </div>
      </div>

      {/* Weekly Reset Indicator (C11) */}
      {board === "WEEKLY" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-info/30 bg-info-soft px-4 py-3 text-xs font-semibold text-info">
          <span className="inline-flex items-center gap-1.5">
            <ClockIcon className="h-4 w-4 shrink-0" />
            <span>Weekly Leaderboard — {weeklyResetText}</span>
          </span>
          <span className="text-fg-muted">
            {isStaffBoard
              ? "Staff-only weekly sprint — visible only to staff"
              : "Staff accounts are excluded automatically"}
          </span>
        </div>
      )}

      {/* My standing: ranked users get a rank; others get an honest note */}
      {myRank && iAmRanked && (
        <div className="lb-me-card sticky top-[68px] z-20 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className={`lb-me-rank ${myRank.rank <= 3 ? "is-top" : ""}`}>
                #{myRank.rank}
              </div>
              <div>
                <p className="text-xs font-semibold text-white/80">
                  Your standing • {isStaffBoard ? "Staff • " : ""}
                  {board.replace("_", " ")}
                </p>
                <p className="text-sm font-bold sm:text-base">{myRank.fullName}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                <SparklesIcon className="h-4 w-4" />
                <CountUp value={myRank.points} /> pts
              </span>
              <span className="inline-flex items-center gap-1 text-white/90">
                <FlameIcon className="h-4 w-4 text-amber-400" />
                {myRank.currentStreak}d
              </span>
              <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold">
                Lv {myRank.level}
              </span>
            </div>
          </div>
        </div>
      )}

      {myRank && !iAmRanked && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm">
          <span className="font-semibold text-fg">
            {NOT_RANKED_TEXT[myRank.notRankedReason] || "You are not ranked on this board."}
          </span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-fg-muted">
              <SparklesIcon className="h-4 w-4 text-warning" />
              {myRank.points} pts
            </span>
            {isStaff && myRank.notRankedReason === "STAFF" && (
              <button
                type="button"
                onClick={() => setScope("STAFF")}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-xl bg-primary px-3 py-1 text-xs font-bold text-white transition-transform active:scale-95"
              >
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                Open Staff Board
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <ErrorState
          title="Could not load leaderboard"
          description={error}
          onRetry={fetchBoard}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="space-y-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-4 w-24" />
              </Card>
            ))}
          </div>
          <Card className="space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-11 w-full" />
            ))}
          </Card>
        </div>
      ) : entries.length === 0 ? (
        <Card>
          <EmptyState
            icon={<TrophyIcon className="h-7 w-7" />}
            title={isStaffBoard ? "No ranked staff yet" : "No ranked students yet"}
            description={
              isStaffBoard
                ? "Complete a test or quiz to claim the #1 spot on the Staff Leaderboard."
                : "Complete a test or quiz to claim the #1 spot on this board."
            }
          />
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-fg">
              {isStaffBoard ? "Top staff performers" : "Top performers"}
            </h2>
            <button
              type="button"
              onClick={celebrate}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3 py-1.5 text-xs font-bold text-fg shadow-[var(--shadow-1)] transition-transform active:scale-95"
            >
              <SparklesIcon className="h-4 w-4 text-warning" />
              Celebrate
            </button>
          </div>

          {/* Top 3 podium — tap any card to fire a rocket */}
          <div ref={podiumRef} className="lb-podium">
            {topThree.map((entry, idx) => (
              <div
                key={entry.userId}
                data-pos={idx + 1}
                role="button"
                tabIndex={0}
                aria-label={`Rank ${entry.rank}: ${entry.fullName}, ${entry.points} points. Tap to celebrate`}
                onClick={handlePodiumTap}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    const r = e.currentTarget.getBoundingClientRect();
                    fx.current?.show({ x: r.left + r.width / 2, y: r.top });
                  }
                }}
                style={{ "--i": 2 - idx }}
                className={`lb-card animate-podium ${TIER[idx]} lb-pos-${idx + 1}`}
              >
                {idx === 0 && <TrophyIcon className="lb-crown h-6 w-6" />}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="lb-medal inline-flex items-center gap-1">
                    <TrophyIcon className="h-3.5 w-3.5" />
                    <span>#{entry.rank}</span>
                  </span>
                  <Badge tone="neutral">Lv {entry.level}</Badge>
                  {isStaffBoard && entry.role && (
                    <Badge tone="primary">{ROLE_LABELS[entry.role] || entry.role}</Badge>
                  )}
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <span className="lb-avatar">
                    <Avatar src={entry.avatarUrl} name={entry.fullName} size="md" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-base font-extrabold text-fg">
                      {entry.fullName}
                    </p>
                    <p className="truncate text-xs font-semibold text-fg-muted">
                      @{entry.username}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="font-display text-2xl font-extrabold text-fg">
                    <CountUp value={entry.points} />{" "}
                    <span className="text-xs font-semibold text-fg-muted">pts</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-fg-muted">
                    <FlameIcon className="h-3.5 w-3.5 text-warning" />
                    {entry.currentStreak}d
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Full Ranking Table */}
          <Card padded={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-surface-2 text-xs font-bold text-fg-muted">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">
                      {isStaffBoard ? "Staff Member" : "Student"}
                    </th>
                    <th className="px-4 py-3">Level</th>
                    <th className="px-4 py-3">Streak</th>
                    <th className="px-4 py-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {entries.map((row, i) => {
                    const isMe = myRank?.userId === row.userId;
                    return (
                      <tr
                        key={row.userId}
                        style={{ "--i": i }}
                        className={`animate-row ${
                          isMe
                            ? "bg-primary-soft"
                            : "transition-colors hover:bg-surface-2"
                        }`}
                      >
                        <td className="whitespace-nowrap px-4 py-3 font-display font-extrabold text-fg">
                          <span className="inline-flex items-center gap-1">
                            {row.rank <= 3 && <TrophyIcon className="h-3.5 w-3.5 text-primary" />}
                            <span>#{row.rank}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar src={row.avatarUrl} name={row.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-fg">
                                {row.fullName}
                                {isStaffBoard && row.role && (
                                  <Badge tone="neutral" className="ml-2 text-[10px]">
                                    {ROLE_LABELS[row.role] || row.role}
                                  </Badge>
                                )}
                                {isMe && (
                                  <Badge tone="primary" className="ml-2 text-[10px]">
                                    You
                                  </Badge>
                                )}
                              </p>
                              <p className="truncate text-xs text-fg-muted">
                                @{row.username}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-fg-muted">
                          Lv {row.level}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-fg-muted">
                          <span className="inline-flex items-center gap-1">
                            <FlameIcon className="h-3.5 w-3.5 text-warning" />
                            {row.currentStreak}d
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-primary">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
