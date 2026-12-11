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
    {
      to: isAuthenticated ? "/dashboard" : "/",
      label: isAuthenticated ? "Home" : "Home",
      icon: HomeIcon,
    },
    { to: "/practice", label: "Practice", icon: PlayIcon },
    { to: "/question-bank", label: "Bank", icon: BookOpenIcon },
    ...(isAuthenticated
      ? [{ to: "/results", label: "Results", icon: ClipboardCheckIcon }]
      : []),
    { to: "/leaderboards", label: "Ranks", icon: TrophyIcon },
    ...(isReviewer
      ? [{ to: "/admin", label: "Admin", icon: ShieldCheckIcon }]
      : []),
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Clean Slim Top Brand Header (No Hamburger Menubar) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link
            to={isAuthenticated ? "/dashboard" : "/"}
            className="flex items-center gap-2"
          >
            <img
              src={qurixLogo}
              alt="Qurix"
              className="h-8 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                  <UserIcon className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                  <span className="max-w-[110px] truncate sm:max-w-none">
                    {user.fullName}
                  </span>
                  {isReviewer && (
                    <span className="hidden sm:inline rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                      {user.role}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Logout"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors"
                >
                  <LogOutIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-[#0B1A4A] px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-blue-900 transition-colors"
                >
                  Start
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content with bottom spacing for fixed Bottom Navbar */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 pb-24 sm:px-6">
        <Outlet />
      </main>

      {/* Fixed Icon Bottom Navbar */}
      <nav
        aria-label="Primary Bottom Navigation"
        className="no-print fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(11,26,74,0.06)]"
      >
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-around px-2">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold transition-colors ${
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
    </div>
  );
}
