import { useCallback, useEffect, useMemo, useState } from "react";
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

export default function LeaderboardPage() {
  const [board, setBoard] = useState("TOTAL");
  const [entries, setEntries] = useState([]);
  const [myRank, setMyRank] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const weeklyResetText = useMemo(() => getNextWeeklyResetIST(), []);

  const fetchBoard = useCallback(() => {
    setLoading(true);
    setError("");
    resultApi
      .getLeaderboard({ board, limit: 30 })
      .then((res) => {
        setEntries(res?.data?.entries || []);
        setMyRank(res?.data?.myRank || null);
      })
      .catch((err) => setError(getErrorMessage(err, "Could not load leaderboard")))
      .finally(() => setLoading(false));
  }, [board]);

  useEffect(() => {
    fetchBoard();
  }, [fetchBoard]);

  const topThree = entries.slice(0, 3);

  return (
    <div className="space-y-6 pb-20 sm:pb-6 animate-fade-up">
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

      {/* My Current Rank Highlight (sticky on desktop/mobile) */}
      {myRank && (
        <div className="sticky top-[68px] z-20 rounded-2xl bg-brand p-4 text-brand-fg shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 font-mono text-base font-extrabold text-amber-300">
                #{myRank.rank}
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-white/75">
                  Your Standing • {board.replace("_", " ")}
                </p>
                <p className="text-sm font-bold sm:text-base">{myRank.fullName}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                <SparklesIcon className="h-4 w-4" />
                {myRank.points} pts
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
          {/* Top 3 Podium */}
          <div className="grid gap-4 sm:grid-cols-3">
            {topThree.map((entry, idx) => {
              const tones = [
                "border-warning/50 bg-warning-soft/40",
                "border-border-strong bg-surface-2/60",
                "border-border bg-surface",
              ];
              return (
                <Card key={entry.userId} className={tones[idx]}>
                  <div className="flex items-center justify-between">
                    <Badge tone={idx === 0 ? "warning" : "neutral"}>
                      <TrophyIcon className="h-3.5 w-3.5" />
                      Rank #{entry.rank}
                    </Badge>
                    <Badge tone="neutral">Lv {entry.level}</Badge>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <Avatar name={entry.fullName} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-fg">
                        {entry.fullName}
                      </p>
                      <p className="truncate text-xs text-fg-muted">
                        @{entry.username}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                    <span className="text-lg font-extrabold text-fg">
                      {entry.points}{" "}
                      <span className="text-xs font-semibold text-fg-muted">pts</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-fg-muted">
                      <FlameIcon className="h-3.5 w-3.5 text-warning" />
                      {entry.currentStreak}d
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Full Ranking Table */}
          <Card padded={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-2 text-xs font-bold uppercase text-fg-muted">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Level</th>
                    <th className="px-4 py-3">Streak</th>
                    <th className="px-4 py-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entries.map((row) => {
                    const isMe = myRank?.userId === row.userId;
                    return (
                      <tr
                        key={row.userId}
                        className={
                          isMe
                            ? "bg-primary-soft/60"
                            : "transition-colors hover:bg-surface-2/60"
                        }
                      >
                        <td className="px-4 py-3 font-mono font-bold text-fg">
                          #{row.rank}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={row.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-fg">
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
                        <td className="px-4 py-3 text-right font-bold text-primary">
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
