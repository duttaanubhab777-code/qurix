import { useCallback, useEffect, useState } from "react";
import { funArenaApi } from "../../../services/funArena.api.js";
import FunArenaIcon from "../../../components/ui/FunArenaIcon.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import Sheet from "../../../components/ui/Sheet.jsx";

const ACCENTS = ["red", "blue", "green", "amber", "violet", "pink", "cyan"];
const KINDS = ["movie", "series", "comic", "format", "tournament", "team", "topic"];

export default function AdminFunArenasPage() {
  const toast = useToast();
  const [arenas, setArenas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);

  const [arenaModalOpen, setArenaModalOpen] = useState(false);
  const [editingArena, setEditingArena] = useState(null);
  const [arenaForm, setArenaForm] = useState({
    name: "",
    slug: "",
    icon: "film",
    accent: "violet",
    tagline: "",
    order: 0,
  });

  const [spotlightForm, setSpotlightForm] = useState({
    title: "",
    kind: "topic",
    year: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await funArenaApi.list({ includeInactive: true });
      const items = res?.data?.items || [];
      setArenas(items);
      if (!selectedId && items.length > 0) {
        setSelectedId(items[0]._id);
      }
    } catch (err) {
      toast?.error?.(err?.response?.data?.message || "Failed to load Fun Arenas");
    } finally {
      setLoading(false);
    }
  }, [selectedId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedArena = arenas.find((a) => a._id === selectedId) || null;

  const openCreate = () => {
    setEditingArena(null);
    setArenaForm({
      name: "",
      slug: "",
      icon: "target",
      accent: "violet",
      tagline: "",
      order: arenas.length + 1,
    });
    setArenaModalOpen(true);
  };

  const openEdit = (arena) => {
    setEditingArena(arena);
    setArenaForm({
      name: arena.name || "",
      slug: arena.slug || "",
      icon: arena.icon || "film",
      accent: arena.accent || "violet",
      tagline: arena.tagline || "",
      order: arena.order ?? 0,
    });
    setArenaModalOpen(true);
  };

  const handleSaveArena = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: arenaForm.name.trim(),
        ...(arenaForm.slug.trim() ? { slug: arenaForm.slug.trim().toLowerCase() } : {}),
        icon: arenaForm.icon.trim() || "film",
        accent: arenaForm.accent,
        tagline: arenaForm.tagline.trim(),
        order: Number(arenaForm.order) || 0,
      };
      if (editingArena) {
        await funArenaApi.update(editingArena._id, payload);
        toast?.success?.("Arena updated");
      } else {
        const res = await funArenaApi.create(payload);
        toast?.success?.("Arena created");
        if (res?.data?.arena?._id) setSelectedId(res.data.arena._id);
      }
      setArenaModalOpen(false);
      await load();
    } catch (err) {
      toast?.error?.(err?.response?.data?.message || "Failed to save arena");
    }
  };

  const handleDeleteArena = async (arena) => {
    try {
      const res = await funArenaApi.remove(arena._id);
      toast?.success?.(res?.message || "Arena updated");
      await load();
    } catch (err) {
      toast?.error?.(err?.response?.data?.message || "Failed to delete arena");
    }
  };

  const handleAddSpotlight = async (e) => {
    e.preventDefault();
    if (!selectedArena || !spotlightForm.title.trim()) return;
    try {
      await funArenaApi.addSpotlight(selectedArena._id, {
        title: spotlightForm.title.trim(),
        kind: spotlightForm.kind,
        year: spotlightForm.year ? Number(spotlightForm.year) : null,
      });
      setSpotlightForm({ title: "", kind: "topic", year: "" });
      toast?.success?.("Spotlight added");
      await load();
    } catch (err) {
      toast?.error?.(err?.response?.data?.message || "Failed to add spotlight");
    }
  };

  const handleDeleteSpotlight = async (slug) => {
    if (!selectedArena) return;
    try {
      const res = await funArenaApi.removeSpotlight(selectedArena._id, slug);
      toast?.success?.(res?.message || "Spotlight removed");
      await load();
    } catch (err) {
      toast?.error?.(err?.response?.data?.message || "Failed to remove spotlight");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[var(--fg)]">Fun Arenas & Spotlights</h1>
          <p className="text-xs text-[var(--fg-muted)]">
            Manage Non-Academic Arenas (Level 1) and Spotlights (Level 2) with live question counts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[40px] rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-[var(--primary-fg)] hover:opacity-95"
        >
          + New Arena
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-[var(--surface-2)]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Arena List */}
          <div className="space-y-2.5 lg:col-span-5">
            {arenas.map((arena) => {
              const active = arena._id === selectedId;
              return (
                <div
                  key={arena._id}
                  onClick={() => setSelectedId(arena._id)}
                  className={`cursor-pointer rounded-2xl border p-4 transition ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                  } ${arena.isActive === false ? "opacity-60" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <FunArenaIcon slug={arena.slug} size="md" />
                      <div>
                        <h2 className="text-sm font-extrabold text-[var(--fg)]">
                          {arena.name}
                          {arena.isActive === false && (
                            <span className="ml-2 rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--fg-muted)]">
                              Inactive
                            </span>
                          )}
                        </h2>
                        <p className="text-[11px] font-mono text-[var(--fg-subtle)]">{arena.slug}</p>
                      </div>
                    </div>
                    <span className="rounded-xl bg-[var(--surface-2)] px-2.5 py-1 text-xs font-bold text-[var(--fg)]">
                      {arena.questionCount ?? 0} Qs
                    </span>
                  </div>
                  {arena.tagline && (
                    <p className="mt-1.5 text-xs text-[var(--fg-muted)]">{arena.tagline}</p>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEdit(arena);
                      }}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--fg)] hover:bg-[var(--surface-2)]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteArena(arena);
                      }}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    >
                      {arena.questionCount > 0 ? "Deactivate" : "Delete"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Spotlights Panel */}
          <div className="lg:col-span-7">
            {selectedArena ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-[var(--fg)]">
                      {selectedArena.icon} {selectedArena.name} — Spotlights
                    </h2>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {selectedArena.questionCount ?? 0} approved questions total ·{" "}
                      {selectedArena.unsortedCount ?? 0} unsorted
                    </p>
                  </div>
                </div>

                {/* Add Spotlight form */}
                <form onSubmit={handleAddSpotlight} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    required
                    placeholder="Spotlight title (e.g. Iron Man, IPL)"
                    value={spotlightForm.title}
                    onChange={(e) => setSpotlightForm((f) => ({ ...f, title: e.target.value }))}
                    className="sm:col-span-5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--fg)]"
                  />
                  <select
                    value={spotlightForm.kind}
                    onChange={(e) => setSpotlightForm((f) => ({ ...f, kind: e.target.value }))}
                    className="sm:col-span-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-xs text-[var(--fg)]"
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>{k}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Year"
                    value={spotlightForm.year}
                    onChange={(e) => setSpotlightForm((f) => ({ ...f, year: e.target.value }))}
                    className="sm:col-span-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 text-xs text-[var(--fg)]"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 rounded-xl bg-[var(--primary)] px-3 py-2 text-xs font-bold text-[var(--primary-fg)]"
                  >
                    Add
                  </button>
                </form>

                {/* Spotlights Table */}
                <div className="max-h-[460px] overflow-y-auto rounded-xl border border-[var(--border)]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[var(--surface-2)] text-[11px] font-bold uppercase text-[var(--fg-muted)]">
                      <tr>
                        <th className="px-3 py-2">Title</th>
                        <th className="px-3 py-2">Kind</th>
                        <th className="px-3 py-2">Year</th>
                        <th className="px-3 py-2 text-right">Questions</th>
                        <th className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {(selectedArena.spotlights || []).map((sp) => (
                        <tr key={sp.slug} className={sp.isActive === false ? "opacity-55" : ""}>
                          <td className="px-3 py-2 font-semibold text-[var(--fg)]">
                            {sp.title}
                            <div className="font-mono text-[10px] text-[var(--fg-subtle)]">{sp.slug}</div>
                          </td>
                          <td className="px-3 py-2 text-[var(--fg-muted)]">{sp.kind}</td>
                          <td className="px-3 py-2 text-[var(--fg-muted)]">{sp.year || "—"}</td>
                          <td className="px-3 py-2 text-right font-bold">{sp.questionCount ?? 0}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSpotlight(sp.slug)}
                              className="text-[11px] font-bold text-[var(--danger)] hover:underline"
                            >
                              {sp.questionCount > 0 ? "Deactivate" : "Delete"}
                            </button>
                          </td>
                        </tr>
                      ))}
                      {(selectedArena.spotlights || []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-[var(--fg-muted)]">
                            No spotlights yet. Add one above.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-xs text-[var(--fg-muted)]">
                Select an arena on the left to manage its spotlights.
              </div>
            )}
          </div>
        </div>
      )}

      <Sheet
        open={arenaModalOpen}
        onClose={() => setArenaModalOpen(false)}
        title={editingArena ? `Edit ${editingArena.name}` : "Create Fun Arena"}
      >
        <form onSubmit={handleSaveArena} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--fg-muted)]">Name</label>
            <input
              type="text"
              required
              value={arenaForm.name}
              onChange={(e) => setArenaForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--fg)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--fg-muted)]">Icon (emoji)</label>
              <input
                type="text"
                value={arenaForm.icon}
                onChange={(e) => setArenaForm((f) => ({ ...f, icon: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--fg)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-[var(--fg-muted)]">Accent</label>
              <select
                value={arenaForm.accent}
                onChange={(e) => setArenaForm((f) => ({ ...f, accent: e.target.value }))}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--fg)]"
              >
                {ACCENTS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-[var(--fg-muted)]">Tagline</label>
            <input
              type="text"
              value={arenaForm.tagline}
              onChange={(e) => setArenaForm((f) => ({ ...f, tagline: e.target.value }))}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--fg)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setArenaModalOpen(false)}
              className="rounded-xl border border-[var(--border)] px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--primary)] px-4 py-2 text-xs font-bold text-[var(--primary-fg)]"
            >
              Save Arena
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
