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
  const { isAuthenticated } = useAuth();

  return (
    <div className="space-y-10 py-3 animate-fade-up">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white px-6 py-10 shadow-sm sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-100/70 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-amber-100/60 blur-3xl" />

        <div className="relative grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-5">
            <img
              src={qurixLogo}
              alt="Qurix — Practice Smarter, Score Better"
              className="h-16 sm:h-20 w-auto object-contain"
            />
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0B1A4A] leading-[1.12]">
              Exam-grade mock tests, built for real rank improvement.
            </h1>
            <p className="max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed">
              Generate adaptive JEE Main, WBJEE, NEET, WBCHSE Board, and Fun Trivia tests in seconds—complete with KaTeX math, live proctoring, and instant step-by-step solutions.
            </p>

            {isAuthenticated ? (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/practice"
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#0B1A4A] px-6 py-3.5 text-base font-bold text-white shadow-sm hover:bg-blue-900 transition-colors"
                >
                  <span>Start Practicing</span>
                  <ArrowRightIcon className="w-5 h-5" />
                </Link>
                <Link
                  to="/question-bank"
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3.5 text-base font-bold text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  <span>Question Bank</span>
                </Link>
                <Link
                  to="/leaderboards"
                  className="inline-flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-base font-bold text-amber-900 hover:bg-amber-100 transition-colors"
                >
                  <TrophyIcon className="w-5 h-5 text-amber-600" />
                  <span>Leaderboards</span>
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#0B1A4A] px-7 py-3.5 text-base font-bold text-white shadow-sm hover:bg-blue-900 transition-colors"
                >
                  <span>Create Free Account</span>
                  <ArrowRightIcon className="w-5 h-5" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-base font-bold text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  <span>Sign In to Continue</span>
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 flex justify-center">
            <div className="relative rounded-3xl border border-blue-100 bg-linear-to-br from-blue-50 via-white to-amber-50 p-8 shadow-sm">
              <img
                src={qurixBookIcon}
                alt="Qurix Study Companion"
                className="mx-auto h-40 w-40 object-contain"
              />
              <div className="mt-4 flex items-center justify-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#0B1A4A] shadow-xs border border-slate-100">
                <ShieldCheckIcon className="w-4 h-4 text-blue-600" />
                <span>EN &amp; BN Bilingual Ready</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs hover:border-blue-200 hover:shadow-md transition-all"
          >
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Icon className="w-6 h-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">{title}</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
