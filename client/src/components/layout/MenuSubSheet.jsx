import { Link } from "react-router-dom";
import { Sheet } from "../ui/index.js";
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

export default function MenuSubSheet({ item, auth, onClose, onBack }) {
  const options = item ? getSubOptions(item.to, auth) : [];
  return (
    <Sheet open={Boolean(item)} onClose={onClose} title={item?.label || ""}>
      <div className="grid grid-cols-2 gap-2.5">
        {options.map((o) => (
          <Link
            key={o.label}
            to={o.to}
            state={o.state}
            onClick={onClose}
            className="flex min-h-20 flex-col justify-center gap-1 rounded-2xl border border-line bg-surface-2 p-3 hover:border-primary hover:bg-primary-soft"
          >
            <span className="text-sm font-extrabold text-fg">{o.label}</span>
            {o.hint && <span className="text-xs text-muted">{o.hint}</span>}
          </Link>
        ))}
      </div>
      <button type="button" onClick={onBack} className="mt-3 min-h-11 w-full rounded-2xl border border-line text-sm font-bold text-fg">
        Back to menu
      </button>
    </Sheet>
  );
}
