import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { Sheet } from "../../components/ui/index.js";
import { SparklesIcon } from "../../components/ui/Icons.jsx";
import { ADMIN_MODULES } from "./adminModules.js";
import "../../styles/AdminConsoleLayout.css";

const ROLE_LABELS = { SUPER_ADMIN: "Super Admin", ADMIN: "Admin", TEACHER: "Teacher" };

const KEYWORDS = {
  "/admin/overview": "home dashboard stats ওভারভিউ",
  "/admin/studio": "question create প্রশ্ন তৈরি",
  "/admin/exams": "test blueprint পরীক্ষা",
  "/admin/fun-arenas": "arena quiz",
  "/admin/passages": "comprehension অনুচ্ছেদ",
  "/admin/users": "student teacher account ইউজার ছাত্র",
  "/admin/audit": "log history লগ",
  "/admin/settings": "maintenance registration সেটিংস",
  "/question-bank": "browse প্রশ্ন ভান্ডার",
};

export default function AdminConsoleLayout() {
  const { role, can, isSuperAdmin } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);

  const modules = [
    ...ADMIN_MODULES.filter(
      (m) => isSuperAdmin || (m.perm ? can(m.perm) : m.anyOf.some((p) => can(p)))
    ),
    { to: "/question-bank", label: "Question Bank", icon: SparklesIcon },
  ];
  const current = modules.find((m) => pathname.startsWith(m.to)) || modules[0];
  const has = (to) => modules.some((m) => m.to === to);

  const actions = [
    ["Write a question", "create", "নতুন প্রশ্ন"],
    ["Review pending questions", "review", "approve রিভিউ"],
    ["Grade answers", "grading", "marking নম্বর"],
    ["Import with OCR", "ocr", "scan image ছবি"],
  ].map(([label, tab, keys]) => ({ to: `/admin/studio?tab=${tab}`, label, keys, icon: current.icon }));

  const q = query.trim().toLowerCase();
  const results = (q ? [...modules, ...actions] : modules).filter((m) =>
    `${m.label} ${m.keys || KEYWORDS[m.to] || ""}`.toLowerCase().includes(q)
  );
  if (q && has("/admin/users")) {
    results.push({ to: `/admin/users?q=${encodeURIComponent(query.trim())}`, label: `Find user “${query.trim()}”`, icon: current.icon });
  }

  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const go = (to) => {
    close();
    navigate(to);
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  return (
    <div className="qx-admin">
      <header className="qx-bar">
        <div className="flex items-center gap-3">
          <span className="qx-mark"><current.icon className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-extrabold text-fg">{current.label}</p>
            <p className="text-xs text-muted">{ROLE_LABELS[role] || "Staff"}</p>
          </div>
          <button type="button" onClick={() => setOpen(true)} className="qx-jump">
            Search or jump<kbd className="hidden lg:inline">Ctrl K</kbd>
          </button>
        </div>
        <nav aria-label="Console modules" className="qx-links">
          {modules.map((m) => (
            <NavLink key={m.to} to={m.to} className="qx-link">{m.label}</NavLink>
          ))}
        </nav>
      </header>

      <div className="min-w-0">
        <Outlet />
      </div>

      <Sheet open={open} onClose={close} title="Where to?" maxWidth="sm:max-w-lg">
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && results[0] && go(results[0].to)}
          placeholder="Page, task or user name"
          aria-label="Search the console"
          className="mb-3 w-full rounded-2xl border border-line bg-surface-2 px-4 py-3 text-sm text-fg"
        />
        <div className="grid grid-cols-2 gap-2">
          {results.map((m, i) => (
            <button key={m.to} type="button" onClick={() => go(m.to)} style={{ "--i": i }} className="qx-in qx-cmd">
              <m.icon className="h-5 w-5 shrink-0 text-primary" />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
        {results.length === 0 && <p className="py-4 text-sm text-muted">Nothing matches. Try “review” or “exam”.</p>}
      </Sheet>
    </div>
  );
}
