import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { resultApi } from "../../services/result.api.js";
import { formatDateIST, getErrorMessage } from "../../utils/format.js";
import {
  ClipboardCheckIcon,
  ArrowRightIcon,
  ClockIcon,
  AlertTriangleIcon,
  SparklesIcon,
} from "../../components/ui/Icons.jsx";

export default function ResultsListPage() {
  const [domain, setDomain] = useState("");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setError("");
    const params = { limit: 30 };
    if (domain) params.domain = domain;
    resultApi
      .listMine(params)
      .then((res) => setItems(res?.data?.results || res?.data?.items || []))
      .catch((err) => setError(getErrorMessage(err, "Could not load results")))
      .finally(() => setLoading(false));
  }, [domain]);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1A4A]">My Test Results</h1>
          <p className="text-sm text-slate-600">
            Review detailed scorecards, subject analytics, and immediate model solutions.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { value: "", label: "All" },
            { value: "ACADEMIC", label: "Academic" },
            { value: "NON_ACADEMIC", label: "Fun Quizzes" },
          ].map((opt) => (
            <button
              key={opt.value || "ALL"}
              type="button"
              onClick={() => setDomain(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                domain === opt.value
                  ? "bg-[#0B1A4A] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangleIcon className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <ClipboardCheckIcon className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-[#0B1A4A]">No Results Yet</h2>
          <p className="mt-1 text-sm text-slate-500">
            Take your first mock test or fun quiz to unlock analytics and leaderboard points.
          </p>
          <Link
            to="/practice"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <span>Start Practicing</span>
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <Link
              key={item._id}
              to={`/results/${item._id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-blue-400 hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-lg px-2.5 py-0.5 text-[11px] font-bold ${
                      item.domain === "NON_ACADEMIC"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    {item.domain === "NON_ACADEMIC" ? "Fun Quiz" : "Academic"}
                  </span>
                  {item.pendingManualCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                      <ClockIcon className="h-3.5 w-3.5" />
                      {item.pendingManualCount} Pending Grading
                    </span>
                  )}
                </div>

                <h2 className="mt-2.5 text-base font-bold text-[#0B1A4A] group-hover:text-blue-600">
                  {item.testId?.title || "Qurix Assessment"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">{formatDateIST(item.evaluatedAt)}</p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-3.5">
                  <div className="whitespace-nowrap">
                    <p className="text-[11px] text-slate-500">Score</p>
                    <p className="text-sm sm:text-base font-extrabold text-[#0B1A4A]">
                      {item.obtainedMarks} / {item.totalMarks}
                    </p>
                  </div>
                  <div className="whitespace-nowrap">
                    <p className="text-[11px] text-slate-500">Accuracy</p>
                    <p className="text-sm sm:text-base font-extrabold text-emerald-600">
                      {item.accuracyPercent ?? 0}%
                    </p>
                  </div>
                  {item.pointsAwarded > 0 && (
                    <div className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1 text-xs font-bold text-amber-700 whitespace-nowrap">
                      <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>+{item.pointsAwarded} pts</span>
                    </div>
                  )}
                </div>

                <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 whitespace-nowrap">
                  <span>View Review</span>
                  <ArrowRightIcon className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
