import { useEffect, useState } from "react";
import { resultApi } from "../../services/result.api.js";
import { getErrorMessage } from "../../utils/format.js";
import {
  TrophyIcon,
  FlameIcon,
  SparklesIcon,
  AlertTriangleIcon,
  UserIcon,
} from "../../components/ui/Icons.jsx";

const BOARDS = [
  { key: "TOTAL", label: "Overall Total" },
  { key: "ACADEMIC", label: "Academic" },
  { key: "NON_ACADEMIC", label: "Fun & Trivia" },
  { key: "WEEKLY", label: "This Week" },
];

export default function LeaderboardPage() {
  const [board, setBoard] = useState("TOTAL");
  const [entries, setEntries] = useState([]);
  const [myRank, setMyRank] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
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

  const topThree = entries.slice(0, 3);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1A4A]">Qurix Leaderboards</h1>
          <p className="text-sm text-slate-600">
            First-attempt points across Academic mocks, Fun Quizzes (100 pts/day cap), and Overall ranks.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {BOARDS.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => setBoard(b.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                board === b.key
                  ? "bg-[#0B1A4A] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* My Current Rank Highlight */}
      {myRank && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-linear-to-r from-[#0B1A4A] to-blue-700 p-5 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15 font-mono text-lg font-extrabold text-amber-300">
              #{myRank.rank}
            </div>
            <div>
              <p className="text-xs font-medium text-sky-200">Your Standing ({board.replace("_", " ")})</p>
              <p className="text-base font-bold">{myRank.fullName}</p>
            </div>
          </div>
          <div className="flex items-center gap-5 text-sm">
            <div className="flex items-center gap-1.5 font-bold text-amber-300">
              <SparklesIcon className="h-4 w-4" />
              <span>{myRank.points} pts</span>
            </div>
            <div className="flex items-center gap-1 text-sky-100">
              <FlameIcon className="h-4 w-4 text-amber-400" />
              <span>{myRank.currentStreak}d streak</span>
            </div>
            <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold">
              Level {myRank.level}
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangleIcon className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No ranked students on this board yet.
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid gap-4 sm:grid-cols-3">
            {topThree.map((entry, idx) => {
              const accents = [
                "border-amber-300 bg-amber-50/60 text-amber-800",
                "border-slate-300 bg-slate-50 text-slate-700",
                "border-orange-200 bg-orange-50/50 text-orange-800",
              ];
              return (
                <div
                  key={entry.userId}
                  className={`rounded-2xl border p-5 shadow-xs ${accents[idx]}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
                      <TrophyIcon className="h-4 w-4" />
                      Rank #{entry.rank}
                    </span>
                    <span className="rounded-lg bg-white/80 px-2 py-0.5 text-[11px] font-bold">
                      Lv {entry.level}
                    </span>
                  </div>
                  <p className="mt-3 text-base font-bold text-[#0B1A4A]">{entry.fullName}</p>
                  <p className="text-xs text-slate-500">@{entry.username}</p>
                  <div className="mt-4 flex items-center justify-between border-t border-black/5 pt-3">
                    <span className="text-lg font-extrabold text-[#0B1A4A]">
                      {entry.points} <span className="text-xs font-semibold">pts</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                      <FlameIcon className="h-3.5 w-3.5 text-amber-500" />
                      {entry.currentStreak}d
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Ranking Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Level</th>
                    <th className="px-4 py-3">Streak</th>
                    <th className="px-4 py-3 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.map((row) => (
                    <tr
                      key={row.userId}
                      className={
                        myRank?.userId === row.userId ? "bg-blue-50/60" : "hover:bg-slate-50"
                      }
                    >
                      <td className="px-4 py-3 font-mono font-bold text-[#0B1A4A]">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                            <UserIcon className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900">{row.fullName}</p>
                            <p className="text-xs text-slate-500">@{row.username}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                        Lv {row.level}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <FlameIcon className="h-3.5 w-3.5 text-amber-500" />
                          {row.currentStreak}d
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-blue-600">
                        {row.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
