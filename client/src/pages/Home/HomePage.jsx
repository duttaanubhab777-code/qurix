import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import qurixLogo from "../../assets/images/qurix-logo.png";
import qurixBookIcon from "../../assets/images/qurix-book-icon.png";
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
    title: "Intelligent 40/40/20 Engine",
    desc: "Auto-balances Hard, Medium, and Easy questions with Smart Cascade, weak-topic focus, and atomic comprehension passages.",
  },
  {
    icon: LayersIcon,
    title: "JEE, WBJEE, Boards & Fun Quizzes",
    desc: "Full KaTeX math rendering, EN/BN language selection, WBJEE partial marking, and board subjective answer sheet support.",
  },
  {
    icon: TrophyIcon,
    title: "3 Dedicated Leaderboards",
    desc: "Compete across Total, Academic, and Non-Academic leaderboards with daily study streaks and 3-strike proctoring.",
  },
  {
    icon: ChartBarIcon,
    title: "Instant Model Solutions & Analytics",
    desc: "Get subject, chapter, and topic accuracy breakdowns right after submission along with downloadable PDF answer sheets.",
  },
];

export default function HomePage() {
  const { isAuthenticated, isReviewer, loading: authLoading } = useAuth();

  return (
    <div className="space-y-10 py-3 animate-fade-up">
      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface px-6 py-10 shadow-sm sm:px-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-warning/12 blur-3xl"
        />

        <div className="relative grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-5">
            <span className="inline-flex rounded-2xl bg-white/95 px-3 py-2 shadow-2xs ring-1 ring-black/5">
              <img
                src={qurixLogo}
                alt="Qurix — Practice Smarter, Score Better"
                width="196"
                height="58"
                decoding="async"
                className="h-12 sm:h-14 w-auto object-contain"
              />
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-brand leading-[1.12]">
              Exam-grade mock tests, built for real rank improvement.
            </h1>
            <p className="max-w-2xl text-base sm:text-lg text-muted leading-relaxed">
              Generate adaptive JEE Main, WBJEE, NEET, WBCHSE Board, and Fun Trivia tests in seconds—complete with KaTeX math, live proctoring, and instant step-by-step solutions.
            </p>

            {isAuthenticated ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/practice"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-primary px-6 py-3 text-base font-bold text-primary-fg shadow-xs hover:opacity-92 transition-opacity active:scale-[0.98]"
                >
                  <span>Start Practicing</span>
                  <ArrowRightIcon className="w-5 h-5" />
                </Link>
                {isReviewer && (
                  <Link
                    to="/question-bank"
                    className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-line-strong bg-surface px-5 py-3 text-base font-bold text-fg hover:bg-surface-2 transition-colors"
                  >
                    <span>Question Bank</span>
                  </Link>
                )}
                <Link
                  to="/leaderboards"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-warning/35 bg-warning/12 px-5 py-3 text-base font-bold text-warning hover:bg-warning/18 transition-colors"
                >
                  <TrophyIcon className="w-5 h-5" />
                  <span>Leaderboards</span>
                </Link>
              </div>
            ) : authLoading ? (
              <div
                className="flex flex-wrap items-center gap-3 pt-2"
                aria-label="Checking session"
              >
                <div className="h-12 w-48 rounded-2xl bg-surface-2 animate-pulse" />
                <div className="h-12 w-40 rounded-2xl bg-surface-2 animate-pulse" />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/register"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-primary px-7 py-3 text-base font-bold text-primary-fg shadow-xs hover:opacity-92 transition-opacity active:scale-[0.98]"
                >
                  <span>Create Free Account</span>
                  <ArrowRightIcon className="w-5 h-5" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-line-strong bg-surface px-6 py-3 text-base font-bold text-fg hover:bg-surface-2 transition-colors"
                >
                  <span>Sign In to Continue</span>
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex justify-center">
            <div className="relative rounded-3xl border border-line bg-surface-2 p-8 shadow-xs">
              <img
                src={qurixBookIcon}
                alt="Qurix Study Companion"
                width="160"
                height="160"
                loading="lazy"
                decoding="async"
                className="mx-auto h-40 w-40 object-contain"
              />
              <div className="mt-4 flex items-center justify-center gap-2 rounded-full bg-surface px-4 py-1.5 text-xs font-bold text-brand shadow-2xs border border-line">
                <ShieldCheckIcon className="w-4 h-4 text-primary" />
                <span>EN &amp; BN Bilingual Ready</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, desc }, idx) => (
          <div
            key={title}
            style={{ "--i": idx }}
            className="animate-stagger rounded-3xl border border-line bg-surface p-6 shadow-xs transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/40"
          >
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <Icon className="w-6 h-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-fg">{title}</h2>
            <p className="mt-2 text-sm text-muted leading-relaxed">{desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
