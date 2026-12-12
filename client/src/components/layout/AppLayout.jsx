import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useMotionMode, useOnlineStatus } from "../../hooks/useMotion.js";
import qurixLogo from "../../assets/images/qurix-logo.png";
import { ThemeToggle, Badge } from "../ui/Primitives.jsx";
import NotificationBell from "../ui/NotificationBell.jsx";
import { useInstallPrompt } from "../../utils/pwa.js";
import {
  HomeIcon,
  PlayIcon,
  BookOpenIcon,
  ClipboardCheckIcon,
  TrophyIcon,
  ShieldCheckIcon,
  LogOutIcon,
  UserIcon,
  WifiOffIcon,
} from "../ui/Icons.jsx";

export default function AppLayout() {
  const { user, role, isAuthenticated, isReviewer, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnlineStatus();
  const { canInstall, promptInstall, dismissInstall } = useInstallPrompt();
  const [scrolled, setScrolled] = useState(false);

  // Sync <html data-motion="full|lite|off"> globally
  useMotionMode(user?.preferences?.motion);

  // Compact header on scroll using passive listener (§6.3 / §6.4)
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navItems = [
    { to: "/dashboard", label: "Home", icon: HomeIcon },
    { to: "/practice", label: "Practice", icon: PlayIcon },
    ...(isReviewer ? [{ to: "/question-bank", label: "Bank", icon: BookOpenIcon }] : []),
    { to: "/results", label: "Results", icon: ClipboardCheckIcon },
    { to: "/leaderboards", label: "Ranks", icon: TrophyIcon },
    ...(isReviewer
      ? [
          {
            to: "/admin",
            label: role === "TEACHER" ? "Studio" : "Admin",
            icon: ShieldCheckIcon,
          },
        ]
      : []),
  ];

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-primary-fg focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Offline banner (§6.5) */}
      {!online && (
        <div
          role="status"
          aria-live="polite"
          className="no-print flex items-center justify-center gap-2 bg-warning/15 px-4 py-2 text-xs font-bold text-warning border-b border-warning/25"
        >
          <WifiOffIcon className="h-4 w-4 shrink-0" />
          <span>You are offline. Saved answers will sync once connection returns.</span>
        </div>
      )}

      {/* Tokenized Glass Header with safe-area top & compact-on-scroll */}
      <header
        className={`no-print qurix-glass-bar safe-top sticky top-0 z-30 border-b border-line transition-shadow duration-200 ${
          scrolled ? "shadow-sm" : ""
        }`}
      >
        <div
          className={`mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 transition-[height] duration-150 ${
            scrolled ? "h-14" : "h-16"
          }`}
        >
          <Link
            to={isAuthenticated ? "/dashboard" : "/"}
            className="flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/35"
          >
            <span className="inline-flex items-center rounded-xl bg-white/95 px-2 py-1 shadow-2xs ring-1 ring-black/5">
              <img
                src={qurixLogo}
                alt="Qurix"
                width="108"
                height="32"
                decoding="async"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </span>
          </Link>

          <div className="flex items-center gap-2">
            {canInstall && (
              <div className="hidden sm:inline-flex items-center rounded-2xl border border-primary/30 bg-primary/10 pl-3 pr-1.5 py-1 text-xs font-bold text-primary">
                <button
                  type="button"
                  onClick={promptInstall}
                  className="hover:underline pr-1.5"
                >
                  Install App
                </button>
                <button
                  type="button"
                  onClick={dismissInstall}
                  aria-label="Dismiss install prompt"
                  className="rounded-full px-1.5 py-0.5 text-primary/70 hover:text-primary"
                >
                  ×
                </button>
              </div>
            )}
            <ThemeToggle />

            {isAuthenticated ? (
              <>
                <NotificationBell />
                <Link
                  to="/profile"
                  className="flex min-h-[40px] items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-sm font-semibold text-fg hover:border-primary/50 hover:bg-surface-3 transition-colors"
                >
                  <UserIcon className="h-4 w-4 text-primary shrink-0" />
                  <span className="max-w-[96px] truncate sm:max-w-none">
                    {user.fullName}
                  </span>
                  {isReviewer && (
                    <Badge tone="warning" className="hidden sm:inline-flex text-[10px] uppercase">
                      {role}
                    </Badge>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Logout"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-muted hover:bg-danger/10 hover:border-danger/30 hover:text-danger transition-colors active:scale-95"
                >
                  <LogOutIcon className="h-4 w-4" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-2xl px-3.5 py-2 text-sm font-bold text-muted hover:bg-surface-2 hover:text-fg transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-2xl bg-primary px-4 py-2 text-sm font-bold text-primary-fg shadow-xs hover:opacity-92 transition-opacity"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content with direction-safe route transition */}
      <main
        id="main-content"
        tabIndex={-1}
        key={location.pathname}
        className={`animate-route-enter flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 ${
          isAuthenticated ? "pb-28" : "pb-12"
        }`}
      >
        <Outlet />
      </main>

      {/* Fixed Bottom Navbar — ONLY visible when logged in, safe-area aware */}
      {isAuthenticated && (
        <nav
          aria-label="Primary Bottom Navigation"
          className="no-print qurix-glass-bar safe-bottom fixed bottom-0 inset-x-0 z-40 border-t border-line shadow-[0_-6px_24px_rgba(11,26,74,0.08)]"
        >
          <div className="mx-auto flex h-[66px] max-w-2xl items-center justify-around px-2">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-xs font-bold transition-colors ${
                    isActive
                      ? "text-primary"
                      : "text-muted hover:text-fg"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`flex h-8 w-12 items-center justify-center rounded-full transition-[background-color,transform] duration-150 ${
                        isActive
                          ? "bg-primary/14 text-primary animate-nav-pop"
                          : "bg-transparent"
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
