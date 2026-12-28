import { useEffect, useMemo, useState } from "react";
import { funArenaApi } from "../../services/funArena.api.js";
import { FUN_CATEGORIES } from "../../pages/Admin/questionProfiles.js";
import Sheet from "./Sheet.jsx";
import FunArenaIcon from "./FunArenaIcon.jsx";
import Spinner from "./Spinner.jsx";
import {
  ChevronDownIcon,
  CheckIcon,
  SearchIcon,
  CloseIcon,
  SparklesIcon,
} from "./Icons.jsx";

const FALLBACK_ARENAS = (FUN_CATEGORIES || []).map((c, idx) => ({
  _id: c.slug || c.value || `fallback-${idx}`,
  name: c.label || c.name || c.slug,
  slug: c.slug || c.value,
  icon: c.icon || "target",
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
  arenasOverride = null,
}) {
  const [fetchedArenas, setFetchedArenas] = useState([]);
  const [loading, setLoading] = useState(!arenasOverride);

  // Popup sheet states
  const [arenaSheetOpen, setArenaSheetOpen] = useState(false);
  const [arenaQuery, setArenaQuery] = useState("");

  const [spotlightSheetOpen, setSpotlightSheetOpen] = useState(false);
  const [spotlightQuery, setSpotlightQuery] = useState("");
  const [showUpcoming, setShowUpcoming] = useState(false);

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

  const selectedArenaObjs = useMemo(
    () => arenas.filter((a) => selectedArenas.includes(a.slug)),
    [arenas, selectedArenas]
  );

  const primaryArena = useMemo(() => {
    if (selectedArenas.length !== 1) return null;
    return arenas.find((a) => a.slug === selectedArenas[0]) || null;
  }, [arenas, selectedArenas]);

  const totalSelectedQuestions = useMemo(
    () => selectedArenaObjs.reduce((sum, a) => sum + (a.questionCount ?? 0), 0),
    [selectedArenaObjs]
  );

  const filteredArenas = useMemo(() => {
    const q = arenaQuery.trim().toLowerCase();
    if (!q) return arenas;
    return arenas.filter(
      (a) =>
        a.name?.toLowerCase().includes(q) ||
        a.slug?.toLowerCase().includes(q) ||
        a.tagline?.toLowerCase().includes(q)
    );
  }, [arenas, arenaQuery]);

  const { availableSpotlights, upcomingSpotlights } = useMemo(() => {
    if (!primaryArena) return { availableSpotlights: [], upcomingSpotlights: [] };
    const list = primaryArena.spotlights || [];
    const q = spotlightQuery.trim().toLowerCase();
    const matches = (sp) => {
      if (!q) return true;
      const title = String(sp.title || sp.name || "").toLowerCase();
      return title.includes(q) || String(sp.slug || "").toLowerCase().includes(q);
    };
    const available = list.filter((sp) => (sp.questionCount ?? 0) > 0 && matches(sp));
    const upcoming = list.filter((sp) => (sp.questionCount ?? 0) === 0 && matches(sp));
    return { availableSpotlights: available, upcomingSpotlights: upcoming };
  }, [primaryArena, spotlightQuery]);

  const spotlightMap = useMemo(() => {
    const map = new Map();
    if (!primaryArena) return map;
    for (const sp of primaryArena.spotlights || []) {
      map.set(sp.slug, sp);
    }
    return map;
  }, [primaryArena]);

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
      setArenaSheetOpen(false);
    }
  };

  const handleSurpriseMe = () => {
    const pool = arenas.filter((a) => (a.questionCount ?? 0) > 0);
    const list = pool.length > 0 ? pool : arenas;
    if (list.length === 0) return;
    const pick = list[Math.floor(Math.random() * list.length)];
    onChangeArenas?.([pick.slug]);
    onChangeSpotlights?.([]);
    setArenaSheetOpen(false);
  };

  const toggleSpotlight = (slug) => {
    const next = selectedSpotlights.includes(slug)
      ? selectedSpotlights.filter((s) => s !== slug)
      : [...selectedSpotlights, slug];
    onChangeSpotlights?.(next);
  };

  const handleSelectAllAvailableSpotlights = () => {
    if (!primaryArena) return;
    const activeSlugs = (primaryArena.spotlights || [])
      .filter((sp) => (sp.questionCount ?? 0) > 0)
      .map((sp) => sp.slug);
    if ((primaryArena.unsortedCount ?? 0) > 0) {
      activeSlugs.push("__unsorted__");
    }
    onChangeSpotlights?.(activeSlugs);
  };

  // Trigger display labels
  const arenaTriggerText = useMemo(() => {
    if (selectedArenaObjs.length === 0) return "Select Fun Arena";
    if (selectedArenaObjs.length === 1) {
      return selectedArenaObjs[0].name;
    }
    return `${selectedArenaObjs.length} Arenas selected`;
  }, [selectedArenaObjs]);

  const spotlightTriggerText = useMemo(() => {
    if (!primaryArena) return "Select a single arena to filter spotlights";
    if (selectedSpotlights.length === 0) {
      return `All ${primaryArena.name} questions`;
    }
    if (selectedSpotlights.length === 1) {
      const slug = selectedSpotlights[0];
      if (slug === "__unsorted__") return "Unsorted / General";
      const sp = spotlightMap.get(slug);
      return sp?.title || sp?.name || slug;
    }
    return `${selectedSpotlights.length} spotlights selected`;
  }, [primaryArena, selectedSpotlights, spotlightMap]);

  const hasUnsorted = (primaryArena?.unsortedCount ?? 0) > 0;
  const unsortedMatchesSearch =
    !spotlightQuery.trim() ||
    "unsorted general all questions".includes(spotlightQuery.trim().toLowerCase());

  return (
    <div
      className="rounded-2xl border border-line bg-surface-2/60 p-4 sm:p-5 space-y-4"
      data-testid="fun-arena-picker"
    >
      {/* Clean Header + Surprise Me */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold text-fg">Fun Arenas &amp; Spotlights</h3>
          <p className="text-xs text-muted">
            Choose one or more arenas and optionally narrow by spotlight.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSurpriseMe}
          disabled={loading || arenas.length === 0}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary/15 active:scale-[0.97] disabled:opacity-50"
        >
          <SparklesIcon className="h-3.5 w-3.5" />
          <span>Surprise Me</span>
        </button>
      </div>

      {/* Dropdown 1: Fun Arena(s) */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted">
          {multiArena ? "Fun Arenas" : "Fun Arena"}
        </label>
        <button
          type="button"
          disabled={loading}
          onClick={() => setArenaSheetOpen(true)}
          aria-label="Choose Fun Arena"
          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border border-line-strong bg-surface px-4 py-2.5 text-left text-[15px] font-medium shadow-2xs transition-[transform,border-color] hover:border-primary active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {!loading && selectedArenaObjs.length === 1 && (
              <FunArenaIcon slug={selectedArenaObjs[0].slug} size="sm" />
            )}
            <span
              className={`truncate ${
                selectedArenaObjs.length > 0 ? "font-semibold text-fg" : "text-subtle"
              }`}
            >
              {loading ? "Loading arenas…" : arenaTriggerText}
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            {!loading && selectedArenaObjs.length > 0 && (
              <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                {totalSelectedQuestions} Qs
              </span>
            )}
            {loading ? (
              <Spinner className="h-4 w-4 text-primary" />
            ) : (
              <ChevronDownIcon className="h-5 w-5 text-muted" />
            )}
          </div>
        </button>

        {/* Compact removable pills when multiple arenas are selected */}
        {selectedArenaObjs.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {selectedArenaObjs.map((arena) => (
              <span
                key={arena.slug}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary"
              >
                <FunArenaIcon slug={arena.slug} size="xs" />
                <span>{arena.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleArena(arena.slug)}
                  aria-label={`Remove ${arena.name}`}
                  className="rounded-full p-0.5 hover:bg-primary/20"
                >
                  <CloseIcon className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Dropdown 2: Spotlights (Optional — shown when single arena selected) */}
      {primaryArena && (
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-muted">
              Spotlights (Optional)
            </label>
            {selectedSpotlights.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeSpotlights?.([])}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                Reset to all
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSpotlightSheetOpen(true)}
            aria-label="Choose Spotlights"
            className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border border-line-strong bg-surface px-4 py-2.5 text-left text-[15px] font-medium shadow-2xs transition-[transform,border-color] hover:border-primary active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/25"
          >
            <span
              className={`truncate ${
                selectedSpotlights.length > 0 ? "font-semibold text-fg" : "text-muted"
              }`}
            >
              {spotlightTriggerText}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {selectedSpotlights.length === 0 ? (
                <span className="rounded-lg bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted">
                  {primaryArena.questionCount ?? 0} Qs
                </span>
              ) : (
                <span className="rounded-lg bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
                  {selectedSpotlights.length} picked
                </span>
              )}
              <ChevronDownIcon className="h-5 w-5 text-muted" />
            </div>
          </button>

          {/* Compact removable chips ONLY for currently selected spotlights */}
          {selectedSpotlights.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {selectedSpotlights.map((slug) => {
                const sp = spotlightMap.get(slug);
                const label =
                  slug === "__unsorted__"
                    ? "Unsorted / General"
                    : sp?.title || sp?.name || slug;
                return (
                  <span
                    key={slug}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-2.5 py-1 text-xs font-semibold text-fg"
                  >
                    <span className="max-w-[180px] truncate">{label}</span>
                    <button
                      type="button"
                      onClick={() => toggleSpotlight(slug)}
                      aria-label={`Remove ${label}`}
                      className="rounded-full p-0.5 text-muted hover:bg-surface-2 hover:text-fg"
                    >
                      <CloseIcon className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Popup Sheet 1: Arena Selector */}
      <Sheet
        open={arenaSheetOpen}
        onClose={() => {
          setArenaSheetOpen(false);
          setArenaQuery("");
        }}
        title={multiArena ? "Select Fun Arenas" : "Select Fun Arena"}
        subtitle={
          multiArena
            ? "Tap one or more arenas to include in your quiz"
            : "Tap an arena to select"
        }
        footer={
          multiArena ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-muted">
                {selectedArenas.length === 0
                  ? "No arena selected"
                  : `${selectedArenas.length} selected · ${totalSelectedQuestions} Qs`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setArenaSheetOpen(false);
                  setArenaQuery("");
                }}
                className="min-h-[42px] rounded-xl bg-primary px-5 py-2 text-sm font-bold text-primary-fg transition hover:opacity-95 active:scale-[0.98]"
              >
                Done
              </button>
            </div>
          ) : null
        }
      >
        <div className="mb-3 space-y-2.5">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={arenaQuery}
              onChange={(e) => setArenaQuery(e.target.value)}
              placeholder="Search arenas…"
              aria-label="Search arenas"
              className="w-full rounded-xl border border-line bg-surface-2 py-2.5 pl-10 pr-3 text-sm text-fg placeholder:text-subtle outline-none focus:border-primary focus:bg-surface"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={handleSurpriseMe}
              className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
            >
              <SparklesIcon className="h-3.5 w-3.5" />
              <span>Surprise Me</span>
            </button>
            {selectedArenas.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onChangeArenas?.([]);
                  onChangeSpotlights?.([]);
                }}
                className="font-semibold text-muted hover:text-fg"
              >
                Clear selection
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          {filteredArenas.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">No matching arenas found.</p>
          ) : (
            filteredArenas.map((arena) => {
              const active = selectedArenas.includes(arena.slug);
              const count = arena.questionCount ?? 0;
              return (
                <button
                  key={arena.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleArena(arena.slug)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors active:scale-[0.99] ${
                    active
                      ? "bg-primary/12 text-brand ring-1 ring-primary/30"
                      : "text-fg hover:bg-surface-2"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <FunArenaIcon slug={arena.slug} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-bold text-fg">{arena.name}</p>
                      {arena.tagline && (
                        <p className="truncate text-xs text-muted">{arena.tagline}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-lg bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted">
                      {count} Qs
                    </span>
                    {active && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-fg">
                        <CheckIcon className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </Sheet>

      {/* Popup Sheet 2: Spotlight Selector */}
      <Sheet
        open={spotlightSheetOpen && Boolean(primaryArena)}
        onClose={() => {
          setSpotlightSheetOpen(false);
          setSpotlightQuery("");
        }}
        title={primaryArena ? `${primaryArena.name} Spotlights` : "Spotlights"}
        subtitle={
          primaryArena
            ? `Leave unselected to draw from all ${primaryArena.name} questions`
            : ""
        }
        footer={
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-muted">
              {selectedSpotlights.length === 0
                ? "Using all questions"
                : `${selectedSpotlights.length} spotlight${
                    selectedSpotlights.length === 1 ? "" : "s"
                  } selected`}
            </span>
            <button
              type="button"
              onClick={() => {
                setSpotlightSheetOpen(false);
                setSpotlightQuery("");
              }}
              className="min-h-[42px] rounded-xl bg-primary px-5 py-2 text-sm font-bold text-primary-fg transition hover:opacity-95 active:scale-[0.98]"
            >
              Done
            </button>
          </div>
        }
      >
        <div className="mb-3 space-y-2.5">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={spotlightQuery}
              onChange={(e) => setSpotlightQuery(e.target.value)}
              placeholder="Search spotlights…"
              aria-label="Search spotlights"
              className="w-full rounded-xl border border-line bg-surface-2 py-2.5 pl-10 pr-3 text-sm text-fg placeholder:text-subtle outline-none focus:border-primary focus:bg-surface"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={handleSelectAllAvailableSpotlights}
              className="font-bold text-primary hover:underline"
            >
              Select all available
            </button>
            {selectedSpotlights.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeSpotlights?.([])}
                className="font-semibold text-muted hover:text-fg"
              >
                Use all questions
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          {/* Playable: Unsorted / General */}
          {hasUnsorted && unsortedMatchesSearch && (
            <button
              type="button"
              aria-pressed={selectedSpotlights.includes("__unsorted__")}
              onClick={() => toggleSpotlight("__unsorted__")}
              className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors active:scale-[0.99] ${
                selectedSpotlights.includes("__unsorted__")
                  ? "bg-primary/12 font-bold text-brand ring-1 ring-primary/30"
                  : "font-medium text-fg hover:bg-surface-2"
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-fg">
                  Unsorted / General
                </p>
                <p className="truncate text-xs text-muted">
                  All general {primaryArena?.name} questions
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-lg bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted">
                  {primaryArena?.unsortedCount} Qs
                </span>
                {selectedSpotlights.includes("__unsorted__") && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-fg">
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
            </button>
          )}

          {/* Playable Spotlights */}
          {availableSpotlights.map((sp) => {
            const active = selectedSpotlights.includes(sp.slug);
            const title = sp.title || sp.name || sp.slug;
            return (
              <button
                key={sp.slug}
                type="button"
                aria-pressed={active}
                onClick={() => toggleSpotlight(sp.slug)}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors active:scale-[0.99] ${
                  active
                    ? "bg-primary/12 font-bold text-brand ring-1 ring-primary/30"
                    : "font-medium text-fg hover:bg-surface-2"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-fg">{title}</p>
                  {sp.year && <p className="text-xs text-muted">{sp.year}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-lg bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted">
                    {sp.questionCount} Qs
                  </span>
                  {active && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-fg">
                      <CheckIcon className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}

          {/* Empty state if search matched nothing */}
          {!hasUnsorted &&
            availableSpotlights.length === 0 &&
            upcomingSpotlights.length === 0 && (
              <p className="py-8 text-center text-sm text-muted">
                No spotlights match your search.
              </p>
            )}

          {/* Collapsible Coming Soon section so 20+ empty spotlights never flood the screen */}
          {upcomingSpotlights.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowUpcoming((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-line bg-surface-2/70 px-3.5 py-2.5 text-xs font-bold text-muted hover:bg-surface-2 hover:text-fg"
              >
                <span>
                  Upcoming spotlights ({upcomingSpotlights.length})
                </span>
                <ChevronDownIcon
                  className={`h-4 w-4 transition-transform ${
                    showUpcoming || spotlightQuery.trim() ? "rotate-180" : ""
                  }`}
                />
              </button>

              {(showUpcoming || Boolean(spotlightQuery.trim())) && (
                <div className="mt-1.5 space-y-1">
                  {upcomingSpotlights.map((sp) => (
                    <div
                      key={sp.slug}
                      className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm text-muted opacity-65"
                    >
                      <span className="truncate">{sp.title || sp.name || sp.slug}</span>
                      <span className="shrink-0 rounded-md bg-surface-2 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                        Soon
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}
