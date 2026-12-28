import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { QurixLogoFull, QurixOwl } from "../../components/ui/BrandAssets.jsx";
import {
  SparklesIcon,
  ShieldCheckIcon,
  TrophyIcon,
  ArrowRightIcon,
  LayersIcon,
  ChartBarIcon,
} from "../../components/ui/Icons.jsx";

const FEATURES = [
  {
    icon: SparklesIcon,
    cardClass: "qx-card-sky",
    title: "Intelligent 40/40/20 Engine",
    desc: "Auto-balances Hard, Medium, and Easy questions with Smart Cascade, weak-topic focus, and atomic comprehension passages.",
  },
  {
    icon: LayersIcon,
    cardClass: "qx-card-mint",
    title: "JEE, WBJEE, Boards & Fun Quizzes",
    desc: "Full KaTeX math rendering, EN/BN language selection, WBJEE partial marking, and board subjective answer sheet support.",
  },
  {
    icon: TrophyIcon,
    cardClass: "qx-card-gold",
    title: "3 Dedicated Leaderboards",
    desc: "Compete across Total, Academic, and Non-Academic leaderboards with daily study streaks and 3-strike proctoring.",
  },
  {
    icon: ChartBarIcon,
    cardClass: "qx-card-coral",
    title: "Instant Model Solutions & Analytics",
    desc: "Get subject, chapter, and topic accuracy breakdowns right after submission along with downloadable PDF answer sheets.",
  },
];

export default function HomePage() {
  const { isAuthenticated, loading: authLoading } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="space-y-8 py-3 animate-fade-up">
      <section className="qx-card-butter px-6 py-9 sm:px-12 sm:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-5">
            <QurixLogoFull className="h-12 sm:h-14 w-auto text-fg" />
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-brand leading-[1.12]">
              Your dream. Our quiz.
            </h1>
            <p className="max-w-2xl text-base sm:text-lg text-fg-muted leading-relaxed">
              Generate adaptive JEE Main, WBJEE, NEET, WBCHSE Board, and Fun Trivia tests in seconds — complete with KaTeX math, live proctoring, and instant step-by-step solutions.
            </p>

            {authLoading ? (
              <div
                className="flex flex-wrap items-center gap-3 pt-2"
                aria-label="Checking session"
              >
                <div className="h-12 w-48 rounded-full bg-surface/70 animate-pulse" />
                <div className="h-12 w-40 rounded-full bg-surface/70 animate-pulse" />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/register"
                  className="qx-pill-btn qx-pill-btn-orange min-h-[48px] px-7 py-3 text-base"
                >
                  <span>Create Free Account</span>
                  <ArrowRightIcon className="w-5 h-5" />
                </Link>
                <Link
                  to="/login"
                  className="qx-pill-btn min-h-[48px] px-6 py-3 text-base"
                >
                  <span>Sign In</span>
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex flex-col items-center justify-center">
            <div className="qx-card flex flex-col items-center justify-center p-8 text-center">
              <QurixOwl className="h-28 w-28 sm:h-32 sm:w-32" />
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-line bg-[var(--pastel-mint)] px-3 py-1 text-xs font-bold text-fg">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                <span>Exam-grade CBT Engine</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, cardClass, title, desc }) => (
          <div key={title} className={`${cardClass} flex flex-col justify-between p-5`}>
            <div>
              <span className="qx-kpi-icon-circle mb-4">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="font-display text-base font-extrabold text-fg">{title}</h2>
              <p className="mt-1.5 text-sm text-fg-muted leading-relaxed">{desc}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
