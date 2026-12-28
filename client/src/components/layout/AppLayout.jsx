import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useMotionMode, useOnlineStatus } from "../../hooks/useMotion.js";
import { ThemeToggle, Badge, Avatar } from "../ui/Primitives.jsx";
import { QurixLogoFull, QurixLogoMark } from "../ui/BrandAssets.jsx";
import NotificationBell from "../ui/NotificationBell.jsx";
import { useInstallPrompt } from "../../utils/pwa.js";
import { prefetchRoute } from "../../routes/AppRoutes.jsx";
import {
  HomeIcon,
  PlayIcon,
  BookOpenIcon,
  ClipboardCheckIcon,
  TrophyIcon,
  ShieldCheckIcon,
  SlidersIcon,
  SearchIcon,
  LogOutIcon,
  UserIcon,
  WifiOffIcon,
  MenuIcon,
  CloseIcon,
  SunIcon,
  MoonIcon,
  DownloadIcon,
} from "../ui/Icons.jsx";
import MenuFlyout from "./MenuFlyout.jsx";
import CommandPalette from "../ui/CommandPalette.jsx";
import { useStudentProfile } from "../../hooks/useStudentProfile.js";
import "../../styles/AppLayout.css";

function getPageTitle(pathname, isAuthenticated) {
  if (!isAuthenticated && (pathname === "/" || pathname === "/login" || pathname === "/register")) {
    return "Qurix";
  }
  if (pathname.startsWith("/dashboard")) return "Dashboard";
  if (pathname.startsWith("/practice")) return "Practice";
  if (pathname.startsWith("/test/")) return "Test Runner";
  if (pathname.startsWith("/results/")) return "Result Review";
  if (pathname === "/results") return "My Results";
  if (pathname.startsWith("/question-bank")) return "Question Bank";
  if (pathname.startsWith("/leaderboards")) return "Ranks";
  if (pathname.startsWith("/profile")) return "Profile";
  if (pathname.startsWith("/admin/studio") || pathname.startsWith("/admin/questions")) return "Question Studio";
  if (pathname.startsWith("/admin/users")) return "Admin Users";
  if (pathname.startsWith("/admin/exams")) return "Exams & Blueprints";
  if (pathname.startsWith("/admin/passages")) return "Passages";
  if (pathname.startsWith("/admin/fun-arenas")) return "Fun Arenas";
  if (pathname.startsWith("/admin/audit")) return "Audit Log";
  if (pathname.startsWith("/admin/settings")) return "Admin Settings";
  if (pathname.startsWith("/admin")) return "Admin Overview";
  return "Qurix";
}

export default function AppLayout() {
  const { user, role, isAuthenticated, isReviewer, isAdmin, isSuperAdmin, can, loading: authLoading, logout } = useAuth();
  const [subItem, setSubItem] = useState(null);
  const { isDark, cycleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnlineStatus();
  const { canInstall, promptInstall, dismissInstall } = useInstallPrompt();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  useStudentProfile();
  const menuContainerRef = useRef(null);

  // Sync <html data-motion="full|lite|off"> globally
  useMotionMode(user?.preferences?.motion);

  // Global Ctrl/Cmd + K Command Palette shortcut
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Compact header on scroll using passive listener
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close popup menu on route change
  useEffect(() => {
    setMenuOpen(false);
    setSubItem(null);
  }, [location.key]);

  useEffect(() => {
    if (!menuOpen) setSubItem(null);
  }, [menuOpen]);

  // Close popup menu on outside click or Escape key
  useEffect(() => {
    if (!menuOpen) return undefined;
    const handleOutside = (e) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key !== "Escape") return;
      if (subItem) setSubItem(null);
      else setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuOpen, subItem]);

  const navItems = [
    { to: "/dashboard", label: "Home", desktopLabel: "Dashboard", icon: HomeIcon },
    { to: "/practice", label: "Practice", desktopLabel: "Practice", icon: PlayIcon },
    ...(isReviewer ? [{ to: "/question-bank", label: "Bank", desktopLabel: "Question Bank", icon: BookOpenIcon }] : []),
    { to: "/results", label: "Results", desktopLabel: "Results", icon: ClipboardCheckIcon },
    { to: "/leaderboards", label: "Ranks", desktopLabel: "Ranks", icon: TrophyIcon },
    ...(isReviewer
      ? [
          {
            to: "/admin",
            label: role === "TEACHER" ? "Studio" : "Admin",
            desktopLabel: role === "TEACHER" ? "Studio" : "Admin",
            icon: ShieldCheckIcon,
          },
        ]
      : []),
  ];

  const desktopSidebarItems = [
    { to: "/dashboard", label: "Dashboard", icon: HomeIcon },
    { to: "/practice", label: "Practice", icon: PlayIcon },
    ...(isReviewer ? [{ to: "/question-bank", label: "Question Bank", icon: BookOpenIcon }] : []),
    { to: "/results", label: "Results", icon: ClipboardCheckIcon },
    { to: "/leaderboards", label: "Ranks", icon: TrophyIcon },
    { to: "/profile", label: "Settings", icon: SlidersIcon },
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

  const openSub = (item) => setSubItem(item);
  const pageTitle = getPageTitle(location.pathname, isAuthenticated);

  const initials = String(user?.fullName || user?.username || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "U";

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:border-[1.5px] focus:border-line focus:bg-[var(--cta)] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[var(--cta-fg)] focus:shadow-[var(--shadow-pill)]"
      >
        Skip to main content
      </a>

      {/* Offline banner */}
      {!online && (
        <div
          role="status"
          aria-live="polite"
          className="no-print flex items-center justify-center gap-2 bg-[var(--pastel-butter)] px-4 py-2 text-xs font-bold text-fg border-b border-line"
        >
          <WifiOffIcon className="h-4 w-4 shrink-0" />
          <span>You are offline. Saved answers will sync once connection returns.</span>
        </div>
      )}

      {/* Top Bar: Mobile shows Q-mark + Navy Page Title; Desktop shows Navy Page Title + Search Pill + Controls */}
      <header
        className={`no-print qurix-glass-bar safe-top sticky top-0 z-30 border-b transition-shadow duration-200 ${
          scrolled ? "shadow-xs" : ""
        }`}
      >
        <div
          className={`mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 transition-[height] duration-150 ${
            scrolled ? "h-15" : "h-17"
          }`}
        >
          {/* Left: Mobile Logo Mark + Navy Page Title (Desktop hides logo mark when sidebar is visible) */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            <Link
              to={isAuthenticated ? "/dashboard" : "/"}
              className={`flex shrink-0 items-center gap-2 rounded-full py-0.5 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/35 group ${
                isAuthenticated ? "lg:hidden" : ""
              }`}
              aria-label="Qurix Home"
            >
              <QurixLogoMark className="h-8 w-8 sm:h-9 sm:w-9 transition-transform duration-150 group-hover:scale-105" />
            </Link>
            <span className="font-display truncate text-lg font-extrabold tracking-tight text-brand sm:text-2xl">
              {pageTitle}
            </span>
          </div>

          {/* Center: Pill Search Trigger (Desktop, authenticated) */}
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Search Qurix (Ctrl+K)"
              className="qx-pill-btn hidden lg:inline-flex h-10 min-w-[190px] justify-start px-4 text-xs font-medium text-muted"
            >
              <SearchIcon className="h-3.5 w-3.5 text-fg" />
              <span>Search...</span>
            </button>
          )}

          {/* Right Controls: Install, Theme, Bell, Menu, Initials Pill / Avatar */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {canInstall && (
              <div className="hidden md:inline-flex items-center rounded-full border-[1.5px] border-line bg-[var(--pastel-butter)] pl-3 pr-1.5 py-1 text-xs font-bold text-fg shadow-[var(--shadow-pill)]">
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
                  className="rounded-full px-1.5 py-0.5 text-fg/70 hover:text-fg"
                >
                  ×
                </button>
              </div>
            )}

            <ThemeToggle />

            {isAuthenticated && <NotificationBell />}

            {/* Popup Menu Trigger & Dropdown */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`qx-pill-btn h-9 w-9 sm:h-10 sm:w-10 p-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                  menuOpen ? "!bg-[var(--bubble)]" : ""
                }`}
              >
                {menuOpen ? (
                  <CloseIcon className="h-4.5 w-4.5 animate-nav-pop" />
                ) : (
                  <MenuIcon className="h-4.5 w-4.5 animate-nav-pop" />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  data-main-menu
                  aria-label="Navigation menu"
                  className={`${subItem ? "qx-rail" : ""} qurix-menu-pop absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-[20px] border-[1.5px] border-line bg-surface p-2.5 shadow-[var(--shadow-2)] z-50`}
                >
                  {isAuthenticated && user && (
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="mb-2 flex items-center gap-3 rounded-2xl border-[1.5px] border-line bg-[var(--pastel-butter)] p-3 hover:brightness-95 transition-all"
                    >
                      <Avatar
                        src={user.avatarUrl}
                        name={user.fullName || "User"}
                        size="md"
                      />
                      <div className="qx-label min-w-0 flex-1">
                        <p className="truncate text-sm font-extrabold text-fg">
                          {user.fullName}
                        </p>
                        <p className="truncate text-xs text-muted">
                          @{user.username}
                        </p>
                        {isReviewer && (
                          <Badge tone="warning" className="mt-1 text-[10px] uppercase">
                            {role}
                          </Badge>
                        )}
                      </div>
                    </Link>
                  )}

                  <div className="space-y-0.5">
                    {isAuthenticated ? (
                      <>
                        {[...navItems, { to: "/profile", label: "Profile & Settings", icon: SlidersIcon }].map((item, idx) => (
                          <button
                            key={item.to}
                            type="button"
                            role="menuitem"
                            aria-haspopup="menu"
                            aria-label={item.label}
                            aria-expanded={subItem?.to === item.to}
                            onClick={() => openSub(item)}
                            onPointerEnter={(e) => e.pointerType === "mouse" && openSub(item)}
                            style={{ "--mi": idx }}
                            className={`qurix-menu-item flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                              (subItem ? subItem.to === item.to : location.pathname.startsWith(item.to))
                                ? "bg-[var(--bubble)] border border-line text-fg"
                                : "text-fg hover:bg-surface-2"
                            }`}
                          >
                            <item.icon className="h-4.5 w-4.5 shrink-0" />
                            <span className="qx-label flex-1">{item.label}</span>
                            <span aria-hidden="true" className="qx-label text-lg text-muted">›</span>
                          </button>
                        ))}
                      </>
                    ) : authLoading ? (
                      <div className="space-y-2 p-2" aria-label="Checking session">
                        <div className="h-9 rounded-full bg-surface-2 animate-pulse" />
                        <div className="h-9 rounded-full bg-surface-2 animate-pulse" />
                      </div>
                    ) : (
                      <>
                        <Link
                          to="/"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="qurix-menu-item flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2"
                        >
                          <HomeIcon className="h-4.5 w-4.5 shrink-0" />
                          <span>Home</span>
                        </Link>
                        <Link
                          to="/login"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="qurix-menu-item flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2"
                        >
                          <UserIcon className="h-4.5 w-4.5 shrink-0" />
                          <span>Sign In</span>
                        </Link>
                        <Link
                          to="/register"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="qurix-menu-item flex items-center gap-3 rounded-full border-[1.5px] border-line bg-[var(--cta)] px-3.5 py-2.5 text-sm font-bold text-[var(--cta-fg)] shadow-[var(--shadow-pill)]"
                        >
                          <PlayIcon className="h-4.5 w-4.5 shrink-0" />
                          <span>Create Account</span>
                        </Link>
                      </>
                    )}
                  </div>

                  <div className="my-2 border-t border-[var(--ink-divider)]" />

                  <div className="space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={cycleTheme}
                      className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2 transition-colors"
                    >
                      <span className="flex items-center gap-3">
                        {isDark ? (
                          <SunIcon className="h-4.5 w-4.5 text-warning" />
                        ) : (
                          <MoonIcon className="h-4.5 w-4.5 text-fg" />
                        )}
                        <span className="qx-label">{isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}</span>
                      </span>
                    </button>

                    {canInstall && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          promptInstall();
                        }}
                        className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold text-primary hover:bg-surface-2 transition-colors"
                      >
                        <DownloadIcon className="h-4.5 w-4.5 shrink-0" />
                        <span className="qx-label">Install Qurix App</span>
                      </button>
                    )}

                    {isAuthenticated && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold text-danger hover:bg-[var(--pastel-coral)]/50 transition-colors"
                      >
                        <LogOutIcon className="h-4.5 w-4.5 shrink-0" />
                        <span className="qx-label">Logout</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              {menuOpen && subItem && (
                <MenuFlyout
                  key={subItem.to}
                  item={subItem}
                  auth={{ isReviewer, isAdmin, isSuperAdmin, can }}
                  onClose={() => setMenuOpen(false)}
                />
              )}
            </div>

            {/* Top-Right Initials / Avatar Pill (Direct Profile Shortcut) */}
            {isAuthenticated ? (
              <Link
                to="/profile"
                onMouseEnter={() => prefetchRoute("/profile")}
                onTouchStart={() => prefetchRoute("/profile")}
                aria-label="Open Profile Settings"
                title="Profile & Settings"
                className="qx-pill-btn h-9 min-w-[40px] px-2.5 sm:h-10 sm:min-w-[48px] sm:px-3 text-xs font-extrabold tracking-wide focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40"
              >
                {user?.avatarUrl ? (
                  <Avatar
                    src={user.avatarUrl}
                    name={user?.fullName || "User"}
                    size="sm"
                    className="!h-7 !w-7"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </Link>
            ) : authLoading ? (
              <span
                aria-label="Checking session"
                className="inline-block h-10 w-12 shrink-0 rounded-full bg-surface-2 animate-pulse"
              />
            ) : (
              <Link
                to="/register"
                className="qx-pill-btn qx-pill-btn-orange hidden sm:inline-flex h-10 px-4 text-sm font-bold"
              >
                Get Started
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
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

      {/* Primary Navigation: White Left Sidebar (Desktop) & Clean White Bottom Bar (Mobile) */}
      {isAuthenticated && (
        <nav
          aria-label="Primary Bottom Navigation"
          className="no-print safe-bottom fixed bottom-0 inset-x-0 z-40"
        >
          <div className="qurix-bottom-scroll no-scrollbar mx-auto flex h-[68px] max-w-2xl flex-nowrap items-center justify-around gap-1 overflow-x-auto px-2">
            {/* Desktop Sidebar Brand Logo */}
            <Link
              to="/dashboard"
              className="hidden lg:flex items-center px-2 pb-5 pt-1 focus-visible:outline-none"
              aria-label="Qurix Dashboard"
            >
              <QurixLogoFull className="h-10 w-auto text-fg" />
            </Link>

            {/* Mobile bottom bar items */}
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={`mob-${to}`}
                to={to}
                onMouseEnter={() => prefetchRoute(to)}
                onTouchStart={() => prefetchRoute(to)}
                className="flex lg:hidden shrink-0 flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors"
              >
                <span className="flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="leading-none whitespace-nowrap">{label}</span>
              </NavLink>
            ))}

            {/* Desktop left sidebar items (includes Settings) */}
            {desktopSidebarItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={`desk-${to}`}
                to={to}
                onMouseEnter={() => prefetchRoute(to)}
                onTouchStart={() => prefetchRoute(to)}
                className="hidden lg:flex shrink-0 items-center gap-3 text-sm transition-colors"
              >
                <span className="flex items-center justify-center">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="leading-none whitespace-nowrap">{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
