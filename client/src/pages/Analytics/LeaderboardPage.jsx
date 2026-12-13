import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCachedQuery } from "../../utils/queryCache.js";
import { resultApi } from "../../services/result.api.js";
import { getErrorMessage } from "../../utils/format.js";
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
} from "../../components/ui/Icons.jsx";

const BOARD_OPTIONS = [
  { value: "TOTAL", label: "Overall" },
  { value: "ACADEMIC", label: "Academic" },
  { value: "NON_ACADEMIC", label: "Fun & Trivia" },
  { value: "WEEKLY", label: "This Week" },
];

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
  STAFF: "Staff accounts are not ranked, so you will not appear on the board.",
  OPTED_OUT: "You are hidden from leaderboards in your settings.",
  INACTIVE: "Your account is not active, so it is not ranked.",
  NO_POINTS_THIS_WEEK: "Earn points this week to enter the weekly board.",
};

const TIER = ["lb-gold", "lb-silver", "lb-bronze"];
const MEDAL = ["🥇", "🥈", "🥉"];

export default function LeaderboardPage() {
  const [board, setBoard] = useState("TOTAL");
  const weeklyResetText = useMemo(() => getNextWeeklyResetIST(), []);
  const fx = useRef(null);
  const podiumRef = useRef(null);
  const celebrated = useRef(new Set());

  const fetcher = useCallback(async () => {
    const res = await resultApi.getLeaderboard({ board, limit: 30 });
    return {
      entries: res?.data?.entries || [],
      myRank: res?.data?.myRank || null,
    };
  }, [board]);

  const {
    data: boardData,
    loading,
    error,
    refetch: fetchBoard,
  } = useCachedQuery(`leaderboard:${board}`, fetcher, {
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

  // Auto show once per board per visit, shortly after the podium has risen
  useEffect(() => {
    if (loading || entries.length === 0) return undefined;
    if (celebrated.current.has(board)) return undefined;
    celebrated.current.add(board);
    const t = setTimeout(celebrate, 650);
    return () => clearTimeout(t);
  }, [loading, entries.length, board, celebrate]);

  const handlePodiumTap = (e) => {
    fx.current?.show({ x: e.clientX, y: e.clientY });
    fx.current?.burst(e.clientX, e.clientY);
  };

  return (
    <div className="space-y-6 pb-20 sm:pb-6 animate-fade-up">
      <Fireworks ref={fx} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
            Qurix Leaderboards
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            First-attempt points across Academic mocks, Fun Quizzes (100 pts/day cap), and weekly sprints.
          </p>
        </div>

        <Tabs
          options={BOARD_OPTIONS}
          value={board}
          onChange={setBoard}
          className="w-full sm:w-auto"
        />
      </div>

      {/* Weekly Reset Indicator (C11) */}
      {board === "WEEKLY" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-info/30 bg-info-soft px-4 py-3 text-xs font-semibold text-info">
          <span className="inline-flex items-center gap-1.5">
            <ClockIcon className="h-4 w-4 shrink-0" />
            <span>Weekly Leaderboard — {weeklyResetText}</span>
          </span>
          <span className="text-fg-muted">Staff accounts are excluded automatically</span>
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
                  Your standing • {board.replace("_", " ")}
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
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm">
          <span className="font-semibold text-fg">
            {NOT_RANKED_TEXT[myRank.notRankedReason] || "You are not ranked on this board."}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-fg-muted">
            <SparklesIcon className="h-4 w-4 text-warning" />
            {myRank.points} pts
          </span>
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
            title="No ranked students yet"
            description="Complete a test or quiz to claim the #1 spot on this board."
          />
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-fg">Top performers</h2>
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
                <div className="flex items-center gap-2">
                  <span className="lb-medal">
                    {MEDAL[idx]} #{entry.rank}
                  </span>
                  <Badge tone="neutral">Lv {entry.level}</Badge>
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
                    <th className="px-4 py-3">Student</th>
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
                          {row.rank <= 3 ? `${MEDAL[row.rank - 1]} ` : "#"}
                          {row.rank <= 3 ? "" : row.rank}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar src={row.avatarUrl} name={row.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-fg">
                                {row.fullName}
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
