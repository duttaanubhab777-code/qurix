import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useMotionMode, useOnlineStatus } from "../../hooks/useMotion.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import { ThemeToggle, Badge, Avatar } from "../ui/Primitives.jsx";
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

  // Compact header on scroll using passive listener (§6.3 / §6.4)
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

  const openSub = (item) => setSubItem(item);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col text-fg">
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

      {/* Tokenized Glass Header with PWA Icon Logo, Popup Menu & Top-Right Avatar */}
      <header
        className={`no-print qurix-glass-bar safe-top sticky top-0 z-30 border-b border-line transition-shadow duration-200 ${
          scrolled ? "shadow-sm" : ""
        }`}
      >
        <div
          className={`mx-auto flex max-w-7xl items-center justify-between gap-2 px-3.5 sm:px-6 transition-[height] duration-150 ${
            scrolled ? "h-14" : "h-16"
          }`}
        >
          {/* Left: PWA Icon Logo + Brand Name (never squishes on 360px mobile) */}
          <Link
            to={isAuthenticated ? "/dashboard" : "/"}
            className="flex shrink-0 items-center gap-2.5 rounded-2xl py-1 pr-1 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/35 group"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1 shadow-xs ring-1 ring-black/8 transition-transform duration-150 group-hover:scale-105">
              <img
                src={qurixIcon}
                alt="Qurix"
                width="32"
                height="32"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </span>
            <span className="font-display text-lg font-extrabold tracking-tight text-fg sm:text-xl">
              Qurix
            </span>
          </Link>

          {/* Right Controls: Theme (Light/Dark only), Bell, Menu Popup, Top-Right Avatar */}
          <div className="flex shrink-0 items-center gap-2">
            {canInstall && (
              <div className="hidden md:inline-flex items-center rounded-2xl border border-primary/30 bg-primary/10 pl-3 pr-1.5 py-1 text-xs font-bold text-primary">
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

            {isAuthenticated && <NotificationBell />}

            {/* Popup Menu Trigger & Dropdown */}
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition-[transform,background-color,border-color] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
                  menuOpen
                    ? "border-primary bg-primary/12 text-primary"
                    : "border-line bg-surface-2 text-fg hover:bg-surface-3"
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
                  className={`${subItem ? "qx-rail" : ""} qurix-menu-pop absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-3xl border border-line bg-surface p-2.5 shadow-xl ring-1 ring-black/5 z-50`}
                >
                  {/* Authenticated User Header inside Popup */}
                  {isAuthenticated && user && (
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="mb-2 flex items-center gap-3 rounded-2xl border border-line bg-surface-2/80 p-3 hover:border-primary/40 transition-colors"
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

                  {/* Navigation Links */}
                  <div className="space-y-0.5">
                    {isAuthenticated ? (
                      <>
                        {[...navItems, { to: "/profile", label: "Profile & Settings", icon: UserIcon }].map((item, idx) => (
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
                            className={`qurix-menu-item flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                              (subItem ? subItem.to === item.to : location.pathname.startsWith(item.to)) ? "bg-primary/12 text-primary" : "text-fg hover:bg-surface-2"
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
                        <div className="h-9 rounded-2xl bg-surface-2 animate-pulse" />
                        <div className="h-9 rounded-2xl bg-surface-2 animate-pulse" />
                      </div>
                    ) : (
                      <>
                        <Link
                          to="/"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="qurix-menu-item flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2"
                        >
                          <HomeIcon className="h-4.5 w-4.5 shrink-0" />
                          <span>Home</span>
                        </Link>
                        <Link
                          to="/login"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="qurix-menu-item flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2"
                        >
                          <UserIcon className="h-4.5 w-4.5 shrink-0" />
                          <span>Sign In</span>
                        </Link>
                        <Link
                          to="/register"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="qurix-menu-item flex items-center gap-3 rounded-2xl bg-primary px-3.5 py-2.5 text-sm font-bold text-primary-fg hover:opacity-92"
                        >
                          <PlayIcon className="h-4.5 w-4.5 shrink-0" />
                          <span>Create Account</span>
                        </Link>
                      </>
                    )}
                  </div>

                  {/* Quick Actions Divider */}
                  <div className="my-2 border-t border-line" />

                  <div className="space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={cycleTheme}
                      className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2 transition-colors"
                    >
                      <span className="flex items-center gap-3">
                        {isDark ? (
                          <SunIcon className="h-4.5 w-4.5 text-warning" />
                        ) : (
                          <MoonIcon className="h-4.5 w-4.5 text-primary" />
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
                        className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-primary hover:bg-primary/10 transition-colors"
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
                        className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-danger hover:bg-danger/10 transition-colors"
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

            {/* Top-Right Avatar (Direct Settings / Profile Shortcut across entire site) */}
            {isAuthenticated ? (
              <Link
                to="/profile"
                onMouseEnter={() => prefetchRoute("/profile")}
                onTouchStart={() => prefetchRoute("/profile")}
                aria-label="Open Profile Settings"
                title="Profile & Settings"
                className="inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40"
              >
                <Avatar
                  src={user?.avatarUrl}
                  name={user?.fullName || "User"}
                  size="sm"
                  ring
                />
              </Link>
            ) : authLoading ? (
              <span
                aria-label="Checking session"
                className="inline-block h-9 w-9 shrink-0 rounded-full bg-surface-2 animate-pulse"
              />
            ) : (
              <Link
                to="/register"
                className="hidden sm:inline-flex shrink-0 rounded-2xl bg-primary px-4 py-2 text-sm font-bold text-primary-fg shadow-xs hover:opacity-92 transition-opacity"
              >
                Get Started
              </Link>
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

      {/* Fixed Horizontally Scrollable Bottom Navbar — ONLY visible when logged in */}
      {isAuthenticated && (
        <nav
          aria-label="Primary Bottom Navigation"
          className="no-print qurix-glass-bar safe-bottom fixed bottom-0 inset-x-0 z-40 border-t border-line shadow-[0_-6px_24px_rgba(11,26,74,0.08)]"
        >
          <div className="qurix-bottom-scroll no-scrollbar mx-auto flex h-[68px] max-w-2xl flex-nowrap items-center justify-start sm:justify-around gap-1 overflow-x-auto px-2">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onMouseEnter={() => prefetchRoute(to)}
                onTouchStart={() => prefetchRoute(to)}
                className={({ isActive }) =>
                  `flex shrink-0 min-w-[74px] sm:flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-1.5 text-xs font-bold transition-colors ${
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
                    <span className="leading-none whitespace-nowrap">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
