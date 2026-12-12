import { useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { Badge, Sheet } from "../../components/ui/index.js";
import {
  ChartBarIcon,
  PlusIcon,
  ClipboardCheckIcon,
  BookOpenIcon,
  LayersIcon,
  UserIcon,
  ShieldCheckIcon,
  SparklesIcon,
  MenuIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "../../components/ui/Icons.jsx";

const ALL_MODULES = [
  {
    to: "/admin/overview",
    label: "Overview",
    shortLabel: "Overview",
    icon: ChartBarIcon,
    perm: "admin:overview",
  },
  {
    to: "/admin/studio",
    label: "Question Studio",
    shortLabel: "Studio",
    icon: PlusIcon,
    perm: "question:create",
  },
  {
    to: "/admin/exams",
    label: "Exams & Blueprints",
    shortLabel: "Exams",
    icon: LayersIcon,
    perm: "test:manage",
  },
  {
    to: "/admin/passages",
    label: "Passages",
    shortLabel: "Passages",
    icon: BookOpenIcon,
    perm: "question:create",
  },
  {
    to: "/admin/users",
    label: "Users",
    shortLabel: "Users",
    icon: UserIcon,
    perm: "user:list",
  },
  {
    to: "/admin/audit",
    label: "Audit Log",
    shortLabel: "Audit",
    icon: ClipboardCheckIcon,
    anyOf: ["audit:view:own", "audit:view:all"],
  },
  {
    to: "/admin/settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: ShieldCheckIcon,
    perm: "settings:manage",
  },
];

const ROLE_BADGE_MAP = {
  SUPER_ADMIN: { label: "Super Admin", tone: "danger" },
  ADMIN: { label: "Admin", tone: "primary" },
  TEACHER: { label: "Teacher", tone: "success" },
};

export default function AdminConsoleLayout() {
  const { role, can, isSuperAdmin } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const visibleModules = useMemo(
    () =>
      ALL_MODULES.filter((m) => {
        if (isSuperAdmin) return true;
        if (m.perm) return can(m.perm);
        if (m.anyOf) return m.anyOf.some((p) => can(p));
        return true;
      }),
    [can, isSuperAdmin]
  );

  const mobilePrimary = visibleModules.slice(0, 4);
  const mobileExtras = visibleModules.slice(4);
  const roleBadge = ROLE_BADGE_MAP[role] || { label: role || "Staff", tone: "neutral" };

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 rounded-3xl border border-border bg-surface p-3 shadow-xs transition-[width] duration-200 lg:sticky lg:top-20 lg:block ${
          collapsed ? "w-[74px]" : "w-60"
        }`}
      >
        <div className="mb-3 flex items-center justify-between gap-2 px-2 py-1">
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold uppercase tracking-wider text-fg-muted">
                Console
              </p>
              <Badge tone={roleBadge.tone} className="mt-1">
                {roleBadge.label}
              </Badge>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2 text-fg-muted hover:text-fg"
          >
            {collapsed ? (
              <ChevronRightIcon className="h-4 w-4" />
            ) : (
              <ChevronLeftIcon className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Console modules" className="space-y-1">
          {visibleModules.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors ${
                    isActive
                      ? "bg-primary text-primary-fg shadow-2xs"
                      : "text-fg-muted hover:bg-surface-2 hover:text-fg"
                  } ${collapsed ? "justify-center" : ""}`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}

          <div className="my-2 border-t border-border pt-2">
            <Link
              to="/question-bank"
              title={collapsed ? "Question Bank" : undefined}
              className={`flex min-h-10 items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-bold text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg ${
                collapsed ? "justify-center" : ""
              }`}
            >
              <SparklesIcon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Question Bank</span>}
            </Link>
          </div>
        </nav>
      </aside>

      {/* Mobile Compact Module Bar (max 4 primary + More sheet) */}
      <div className="rounded-2xl border border-border bg-surface p-1.5 shadow-xs lg:hidden">
        <div className="grid grid-cols-5 gap-1">
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-bold transition-colors ${
                  active
                    ? "bg-primary text-primary-fg"
                    : "text-fg-muted hover:bg-surface-2"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[10px] font-bold transition-colors ${
              mobileExtras.some((m) => location.pathname.startsWith(m.to))
                ? "bg-primary-soft text-primary"
                : "text-fg-muted hover:bg-surface-2"
            }`}
          >
            <MenuIcon className="h-4 w-4" />
            <span>More</span>
          </button>
        </div>
      </div>

      {/* Main Module Viewport */}
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>

      {/* Mobile "More" Console Sheet */}
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Console Modules">
        <div className="space-y-2">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-fg-muted">Signed in role</span>
            <Badge tone={roleBadge.tone}>{roleBadge.label}</Badge>
          </div>

          {visibleModules.map((item) => {
            const Icon = item.icon;
            const active = location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMoreOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm font-bold transition-colors ${
                  active
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-surface text-fg hover:bg-surface-2"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <Link
            to="/question-bank"
            onClick={() => setMoreOpen(false)}
            className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-bold text-fg hover:bg-surface-2"
          >
            <SparklesIcon className="h-4 w-4 shrink-0" />
            <span>Question Bank</span>
          </Link>
        </div>
      </Sheet>
    </div>
  );
}
