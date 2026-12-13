import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { SparklesIcon } from "../../components/ui/Icons.jsx";
import { ADMIN_MODULES } from "./adminModules.js";

const ROLE_LABELS = { SUPER_ADMIN: "Super Admin", ADMIN: "Admin", TEACHER: "Teacher" };

export default function AdminConsoleLayout() {
  const { role, can, isSuperAdmin } = useAuth();
  const modules = [
    ...ADMIN_MODULES.filter(
      (m) => isSuperAdmin || (m.perm ? can(m.perm) : m.anyOf.some((p) => can(p)))
    ),
    { to: "/question-bank", label: "Question Bank", shortLabel: "Bank", icon: SparklesIcon },
  ];

  return (
    <div className="qx-admin">
      <header className="qx-deck">
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-lg font-extrabold sm:text-xl">Control room</p>
          <span className="qx-role">{ROLE_LABELS[role] || role || "Staff"}</span>
        </div>
        <nav aria-label="Console modules" className="qx-nav">
          {modules.map(({ to, label, shortLabel, icon: Icon }) => (
            <NavLink key={to} to={to} aria-label={label} className="qx-tile">
              <Icon className="h-5 w-5 shrink-0" />
              <span>{shortLabel}</span>
            </NavLink>
          ))}
        </nav>
      </header>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
