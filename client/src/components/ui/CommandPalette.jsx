import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Sheet from "./Sheet.jsx";
import * as AuthModule from "../../context/AuthContext.jsx";
import { useT } from "../../i18n/useT.js";
import {
  HomeIcon,
  PlayIcon,
  ShieldCheckIcon,
  ClipboardCheckIcon,
  TrophyIcon,
  SlidersIcon,
  BookOpenIcon,
  SparklesIcon,
  FlameIcon,
} from "./Icons.jsx";

/**
 * Global Command Palette (Ctrl+K / Cmd+K).
 * Quick jump to Practice, Question Bank, Results, Fun Arena, or Profile preferences.
 */
export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  let auth = null;
  try {
    auth = typeof AuthModule.useOptionalAuth === "function" ? AuthModule.useOptionalAuth() : AuthModule.useAuth?.();
  } catch {
    auth = null;
  }
  const { t } = useT();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const actions = useMemo(() => {
    const list = [
      { id: "dash", label: "Go to Dashboard", keywords: "home dashboard overview", to: "/dashboard", icon: HomeIcon },
      { id: "practice", label: "Open Practice & Mock Tests", keywords: "practice exam blueprint custom", to: "/practice", icon: PlayIcon },
      { id: "marvel", label: "Start Marvel Studios Fun Quiz", keywords: "marvel fun arena trivia quiz", to: "/practice?tab=custom&domain=NON_ACADEMIC&arena=marvel-studios", icon: ShieldCheckIcon },
      { id: "results", label: "View My Results", keywords: "results score analytics", to: "/results", icon: ClipboardCheckIcon },
      { id: "leaderboard", label: "Open Leaderboard", keywords: "leaderboard rank points", to: "/leaderboards", icon: TrophyIcon },
      { id: "profile", label: "Change Class / Target Exam / Language", keywords: "class exam language profile settings", to: "/profile", icon: SlidersIcon },
    ];
    if (auth?.isTeacher || auth?.isAdmin) {
      list.push(
        { id: "bank", label: "Open Question Bank", keywords: "question bank filter search", to: "/question-bank", icon: BookOpenIcon },
        { id: "studio", label: "Open Question Studio", keywords: "admin studio create question", to: "/admin/studio", icon: SparklesIcon }
      );
    }
    if (auth?.isAdmin) {
      list.push({ id: "arenas", label: "Manage Fun Arenas & Spotlights", keywords: "fun arenas spotlights admin", to: "/admin/fun-arenas", icon: FlameIcon });
    }
    return list;
  }, [auth?.isTeacher, auth?.isAdmin]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.keywords.includes(q)
    );
  }, [actions, query]);

  const runAction = (to) => {
    onClose?.();
    navigate(to);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Quick Jump" subtitle="Press Esc to close">
      <div className="space-y-3">
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("nav.commandPlaceholder")}
          className="w-full rounded-full border-[1.25px] border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-sm text-[var(--fg)] focus:border-[var(--primary)] focus:outline-none"
        />
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => runAction(item.to)}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm font-semibold text-[var(--fg)] transition hover:bg-[var(--bubble)]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="py-6 text-center text-xs text-[var(--fg-muted)]">
              No matching shortcuts.
            </p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
