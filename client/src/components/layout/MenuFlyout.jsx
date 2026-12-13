import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ADMIN_MODULES } from "../../pages/Admin/adminModules.js";

const opt = (label, hint, to, state) => ({ label, hint, to, state });

export function getSubOptions(to, { isReviewer, isAdmin, isSuperAdmin, can }) {
  switch (to) {
    case "/dashboard":
      return [
        opt("My dashboard", "Progress and recent activity", "/dashboard"),
        opt("Start a test", "Jump to mock tests", "/practice", { tab: "blueprints" }),
        opt("Latest results", "Your recent scorecards", "/results"),
      ];
    case "/practice":
      return [
        opt("Mock tests", "Ready-made exam blueprints", "/practice", { tab: "blueprints" }),
        opt("Custom practice", "Pick subject, chapter and count", "/practice", { tab: "custom" }),
      ];
    case "/question-bank":
      return [
        opt("Browse questions", "Search and filter the bank", "/question-bank"),
        opt("Create question", "Open Question Studio", "/admin/studio?tab=create"),
        opt("Passages", "Comprehension passages", "/admin/passages"),
      ];
    case "/results":
      return [
        opt("All results", "Every attempt", "/results", { domain: "" }),
        opt("Academic", "Exam and board tests", "/results", { domain: "ACADEMIC" }),
        opt("Fun quizzes", "Non-academic attempts", "/results", { domain: "NON_ACADEMIC" }),
      ];
    case "/leaderboards":
      return [
        opt("All-time ranks", "Total points", "/leaderboards", { board: "TOTAL" }),
        opt("Weekly ranks", "This week’s points", "/leaderboards", { board: "WEEKLY" }),
      ];
    case "/profile":
      return [
        opt("Appearance", "Theme and motion", "/profile", { section: "appearance" }),
        opt("Personal details", "Name, phone and goals", "/profile", { section: "details" }),
        opt("Password", "Change your password", "/profile", { section: "password" }),
        opt("Sessions", "Devices signed in", "/profile", { section: "sessions" }),
      ];
    case "/admin": {
      if (!isReviewer && !isAdmin) return [];
      const allowed = ADMIN_MODULES.filter(
        (m) => isSuperAdmin || (m.perm ? can?.(m.perm) : m.anyOf.some((p) => can?.(p)))
      );
      return allowed.map((m) => opt(m.label, "", m.to));
    }
    default:
      return [];
  }
}

export default function MenuFlyout({ item, auth, onClose }) {
  const ref = useRef(null);
  const [top, setTop] = useState(0);

  // Line up with the tapped row, but never hang below the main menu
  useLayoutEffect(() => {
    const el = ref.current;
    const menu = el?.parentElement?.querySelector("[data-main-menu]");
    if (!menu) return;
    // Measured after the menu has folded, because folding moves the rows
    const row = menu.querySelector('[aria-expanded="true"]');
    setTop(Math.max(0, Math.min(row?.offsetTop ?? 0, menu.offsetHeight - el.offsetHeight)));
  }, [item]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={`${item.label} options`}
      style={{ marginTop: top }}
      className="qx-flyout absolute z-50 rounded-3xl border border-line bg-surface p-2 shadow-xl"
    >
      <p className="px-3 pb-1.5 pt-1 text-xs font-bold text-muted">{item.label}</p>
      {getSubOptions(item.to, auth).map((o, i) => {
        const Icon = ADMIN_MODULES.find((m) => m.to === o.to)?.icon || item.icon;
        return (
          <Link
            key={o.label}
            to={o.to}
            state={o.state}
            role="menuitem"
            onClick={onClose}
            style={{ "--mi": i }}
            className="qurix-menu-item flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-sm font-bold text-fg hover:bg-primary/12 hover:text-primary"
          >
            <Icon className="h-4.5 w-4.5 shrink-0" />
            <span>{o.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
