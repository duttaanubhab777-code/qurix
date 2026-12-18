import { useEffect, useMemo, useState } from "react";
import { funArenaApi } from "../../services/funArena.api.js";
import { FUN_CATEGORIES } from "../../pages/Admin/questionProfiles.js";
import { useLabels } from "../../constants/labels.js";
import { useT } from "../../i18n/useT.js";

const FALLBACK_ARENAS = (FUN_CATEGORIES || []).map((c, idx) => ({
  _id: c.slug || c.value || `fallback-${idx}`,
  name: c.label || c.name || c.slug,
  slug: c.slug || c.value,
  icon: c.icon || "🎯",
  accent: "violet",
  tagline: c.desc || "",
  questionCount: 0,
  unsortedCount: 0,
  spotlights: [],
}));

export default function FunArenaPicker({
  selectedArenas = [],
  selectedSpotlights = [],
  onChangeArenas,
  onChangeSpotlights,
  multiArena = false,
  language = "EN",
  arenasOverride = null,
}) {
  const labels = useLabels("NON_ACADEMIC", language);
  const { t } = useT(language);
  const [fetchedArenas, setFetchedArenas] = useState([]);
  const [loading, setLoading] = useState(!arenasOverride);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (Array.isArray(arenasOverride)) return undefined;
    let active = true;
    funArenaApi
      .list()
      .then((res) => {
        if (!active) return;
        const items = res?.data?.items || [];
        setFetchedArenas(items.length > 0 ? items : FALLBACK_ARENAS);
      })
      .catch(() => {
        if (active) setFetchedArenas(FALLBACK_ARENAS);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [arenasOverride]);

  const arenas = Array.isArray(arenasOverride) ? arenasOverride : fetchedArenas;

  const filteredArenas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return arenas;
    return arenas.filter(
      (a) =>
        a.name?.toLowerCase().includes(q) ||
        a.slug?.toLowerCase().includes(q) ||
        a.tagline?.toLowerCase().includes(q)
    );
  }, [arenas, search]);

  const primaryArena = useMemo(() => {
    if (selectedArenas.length !== 1) return null;
    return arenas.find((a) => a.slug === selectedArenas[0]) || null;
  }, [arenas, selectedArenas]);

  const handleToggleArena = (slug) => {
    if (multiArena) {
      const next = selectedArenas.includes(slug)
        ? selectedArenas.filter((s) => s !== slug)
        : [...selectedArenas, slug];
      onChangeArenas?.(next);
      onChangeSpotlights?.([]);
    } else {
      onChangeArenas?.([slug]);
      onChangeSpotlights?.([]);
    }
  };

  const handleSurpriseMe = () => {
    const pool = arenas.filter((a) => (a.questionCount ?? 0) > 0);
    const list = pool.length > 0 ? pool : arenas;
    if (list.length === 0) return;
    const pick = list[Math.floor(Math.random() * list.length)];
    onChangeArenas?.([pick.slug]);
    onChangeSpotlights?.([]);
  };

  const toggleSpotlight = (slug) => {
    const next = selectedSpotlights.includes(slug)
      ? selectedSpotlights.filter((s) => s !== slug)
      : [...selectedSpotlights, slug];
    onChangeSpotlights?.(next);
  };

  const handleSelectAllSpotlights = () => {
    if (!primaryArena) return;
    const activeSlugs = (primaryArena.spotlights || [])
      .filter((sp) => (sp.questionCount ?? 0) > 0)
      .map((sp) => sp.slug);
    if ((primaryArena.unsortedCount ?? 0) > 0) {
      activeSlugs.push("__unsorted__");
    }
    onChangeSpotlights?.(activeSlugs);
  };

  return (
    <div className="fun-arena-surface p-4 sm:p-5 space-y-5" data-testid="fun-arena-picker">
      {/* Header + Search + Surprise Me */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-white">
            {labels.l1Plural}
          </h3>
          <p className="text-xs text-slate-300">
            Pick your {labels.l1.toLowerCase()} and optional {labels.l2Plural.toLowerCase()}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSurpriseMe}
          className="min-h-[38px] rounded-xl bg-violet-500/30 border border-violet-300/40 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-violet-500/45 active:scale-[0.97]"
        >
          🎲 {t("practice.surpriseMe")}
        </button>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={`Search ${labels.l1Plural.toLowerCase()}…`}
        aria-label={`Search ${labels.l1Plural}`}
        className="w-full rounded-xl border border-white/15 bg-slate-950/60 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-violet-400 focus:outline-none"
      />

      {/* Arena Grid: 2-col phone, 4-col desktop */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/10" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {filteredArenas.map((arena) => {
            const active = selectedArenas.includes(arena.slug);
            return (
              <button
                key={arena.slug}
                type="button"
                aria-pressed={active}
                onClick={() => handleToggleArena(arena.slug)}
                className={`fun-arena-card flex min-h-[110px] flex-col justify-between p-3.5 text-left ${
                  active ? "ring-2 ring-violet-400 border-violet-300/80" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl" aria-hidden="true">
                    {arena.icon || "🎯"}
                  </span>
                  <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-200">
                    {arena.questionCount ?? 0} Qs
                  </span>
                </div>
                <div className="mt-2">
                  <p className="text-sm font-extrabold text-white leading-tight">
                    {arena.name}
                  </p>
                  {arena.tagline && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-300">
                      {arena.tagline}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Spotlight Picker for single selected Arena */}
      {primaryArena && (
        <div className="space-y-3 border-t border-white/15 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-white">
                {primaryArena.icon} {primaryArena.name} · {labels.l2Plural}
              </h4>
              <p className="text-[11px] text-slate-300">
                Leave unselected to draw from all {primaryArena.name} questions
              </p>
            </div>
            <button
              type="button"
              onClick={handleSelectAllSpotlights}
              className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
            >
              {t("practice.selectAll")}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {/* Virtual Unsorted Spotlight so legacy/unfiled questions are always playable */}
            {(primaryArena.unsortedCount ?? 0) > 0 && (
              <button
                type="button"
                aria-pressed={selectedSpotlights.includes("__unsorted__")}
                onClick={() => toggleSpotlight("__unsorted__")}
                className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  selectedSpotlights.includes("__unsorted__")
                    ? "border-amber-300 bg-amber-400/25 text-white"
                    : "border-white/20 bg-slate-900/70 text-slate-100 hover:border-white/40"
                }`}
              >
                {labels.unsorted} · {primaryArena.unsortedCount}
              </button>
            )}

            {(primaryArena.spotlights || []).map((sp) => {
              const count = sp.questionCount ?? 0;
              const disabled = count === 0;
              const active = selectedSpotlights.includes(sp.slug);
              return (
                <button
                  key={sp.slug}
                  type="button"
                  disabled={disabled}
                  aria-pressed={active}
                  onClick={() => toggleSpotlight(sp.slug)}
                  className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    disabled
                      ? "cursor-not-allowed border-white/10 bg-white/5 text-slate-400 opacity-60"
                      : active
                        ? "border-violet-300 bg-violet-500/35 text-white"
                        : "border-white/20 bg-slate-900/70 text-slate-100 hover:border-violet-300/60"
                  }`}
                >
                  <span>{sp.title}</span>
                  <span className="ml-1.5 text-[11px] opacity-85">
                    · {disabled ? t("practice.comingSoon") : count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
