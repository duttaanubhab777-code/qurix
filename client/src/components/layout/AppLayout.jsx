import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import qurixLogo from "../../assets/images/qurix-logo.png";
import {
  HomeIcon,
  PlayIcon,
  BookOpenIcon,
  ClipboardCheckIcon,
  TrophyIcon,
  ShieldCheckIcon,
  LogOutIcon,
  UserIcon,
} from "../ui/Icons.jsx";

export default function AppLayout() {
  const { user, isAuthenticated, isReviewer, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = [
    { to: "/dashboard", label: "Home", icon: HomeIcon },
    { to: "/practice", label: "Practice", icon: PlayIcon },
    ...(isReviewer ? [{ to: "/question-bank", label: "Bank", icon: BookOpenIcon }] : []),
    { to: "/results", label: "Results", icon: ClipboardCheckIcon },
    { to: "/leaderboards", label: "Ranks", icon: TrophyIcon },
    ...(isReviewer ? [{ to: "/admin", label: "Admin", icon: ShieldCheckIcon }] : []),
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7fb] text-slate-900">
      {/* Clean Glassmorphism Top Header */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/92 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link
            to={isAuthenticated ? "/dashboard" : "/"}
            className="flex items-center gap-2"
          >
            <img
              src={qurixLogo}
              alt="Qurix"
              className="h-9 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-sm font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50/60 transition-colors"
                >
                  <UserIcon className="h-4 w-4 text-blue-600 shrink-0" />
                  <span className="max-w-[115px] truncate sm:max-w-none">
                    {user.fullName}
                  </span>
                  {isReviewer && (
                    <span className="hidden sm:inline rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-800">
                      {user.role}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Logout"
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors"
                >
                  <LogOutIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-2xl px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-2xl bg-[#0B1A4A] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-900 transition-colors"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 ${
          isAuthenticated ? "pb-28" : "pb-12"
        }`}
      >
        <Outlet />
      </main>

      {/* Fixed Bottom Navbar — ONLY visible when logged in */}
      {isAuthenticated && (
        <nav
          aria-label="Primary Bottom Navigation"
          className="no-print fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-lg shadow-[0_-6px_24px_rgba(11,26,74,0.08)]"
        >
          <div className="mx-auto flex h-[68px] max-w-2xl items-center justify-around px-2">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-xs font-bold transition-colors ${
                    isActive
                      ? "text-blue-600"
                      : "text-slate-500 hover:text-slate-900"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                        isActive ? "bg-blue-50 text-blue-600" : "bg-transparent"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="leading-none">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
