import { useCallback, useEffect, useMemo, useState } from "react";
import { adminApi } from "../../services/admin.api.js";
import { catalogueApi } from "../../services/catalogue.api.js";
import { useDebounce } from "../../hooks/useDebounce.js";
import { formatDateIST, getErrorMessage } from "../../utils/format.js";
import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import Spinner from "../../components/ui/Spinner.jsx";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  SearchIcon,
  ShieldCheckIcon,
  TrashIcon,
  UsersIcon,
} from "../../components/ui/Icons.jsx";
import { Chip, SectionCard, inputCls } from "./StudioParts.jsx";

const ROLE_OPTIONS = [
  { value: "STUDENT", label: "Student", sublabel: "Can practice & take tests only" },
  { value: "TEACHER", label: "Teacher", sublabel: "Can create & edit own questions & tests" },
  { value: "ADMIN", label: "Admin", sublabel: "Can review, approve & manage users" },
];

const ROLE_FILTER_OPTIONS = [
  { value: "", label: "All Roles" },
  ...ROLE_OPTIONS,
  { value: "SUPER_ADMIN", label: "Super Admin", sublabel: "Controlled via SUPER_ADMIN_EMAILS env" },
];

/**
 * Tab 5: Admin Power Suite — Platform KPIs, User Role/Status Control, Syllabus Cleanup & Audit Log.
 */
export default function AdminManageTab({
  currentUserId,
  subjects,
  onReloadCatalogue,
  onNotice,
}) {
  const [subTab, setSubTab] = useState("users");
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Users
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [busyUserId, setBusyUserId] = useState("");
  const [statusConfirm, setStatusConfirm] = useState(null);
  const debouncedUserSearch = useDebounce(userSearch, 300);

  // Syllabus Manager
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [manageChapters, setManageChapters] = useState([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [mergeTargetByChapter, setMergeTargetByChapter] = useState({});
  const [mergingChapterId, setMergingChapterId] = useState("");

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await adminApi.getOverview();
      setOverview(res?.data || null);
    } catch (err) {
      onNotice?.({ type: "error", text: getErrorMessage(err, "Could not load admin overview") });
    } finally {
      setLoadingOverview(false);
    }
  }, [onNotice]);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const params = { limit: 40 };
      if (debouncedUserSearch.trim()) params.search = debouncedUserSearch.trim();
      if (roleFilter) params.role = roleFilter;
      const res = await adminApi.listUsers(params);
      setUsers(res?.data?.users || []);
    } catch (err) {
      onNotice?.({ type: "error", text: getErrorMessage(err, "Could not load users") });
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedUserSearch, roleFilter, onNotice]);

  const loadManageChapters = useCallback(async (sid) => {
    if (!sid) {
      setManageChapters([]);
      return;
    }
    setLoadingChapters(true);
    try {
      const res = await catalogueApi.listChapters({ subjectId: sid, limit: 200 });
      setManageChapters(res?.data?.chapters || []);
    } catch (err) {
      onNotice?.({ type: "error", text: getErrorMessage(err, "Could not load chapters") });
    } finally {
      setLoadingChapters(false);
    }
  }, [onNotice]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (subTab === "users") loadUsers();
  }, [subTab, loadUsers]);

  useEffect(() => {
    if (subTab === "syllabus" && selectedSubjectId) {
      loadManageChapters(selectedSubjectId);
    }
  }, [subTab, selectedSubjectId, loadManageChapters]);

  const handleRoleChange = async (userId, nextRole) => {
    setBusyUserId(userId);
    try {
      const res = await adminApi.updateUserRole(userId, nextRole);
      const updated = res?.data?.user;
      setUsers((prev) =>
        prev.map((u) => (u._id === userId ? { ...u, role: updated?.role || nextRole } : u))
      );
      onNotice?.({ type: "success", text: `Updated role to ${nextRole}.` });
    } catch (err) {
      onNotice?.({ type: "error", text: getErrorMessage(err, "Role update failed") });
    } finally {
      setBusyUserId("");
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusConfirm) return;
    const { user, nextStatus } = statusConfirm;
    setBusyUserId(user._id);
    try {
      const res = await adminApi.updateUserStatus(user._id, nextStatus);
      const updated = res?.data?.user;
      setUsers((prev) =>
        prev.map((u) => (u._id === user._id ? { ...u, status: updated?.status || nextStatus } : u))
      );
      onNotice?.({
        type: "success",
        text: `${user.fullName} is now ${nextStatus}.`,
      });
      setStatusConfirm(null);
    } catch (err) {
      onNotice?.({ type: "error", text: getErrorMessage(err, "Status update failed") });
    } finally {
      setBusyUserId("");
    }
  };

  const handleConfirmDeleteSyllabus = async () => {
    if (!deleteTarget) return;
    setDeletingItem(true);
    setDeleteError("");
    try {
      if (deleteTarget.kind === "subject") {
        await catalogueApi.deleteSubject(deleteTarget.id);
        if (selectedSubjectId === deleteTarget.id) {
          setSelectedSubjectId("");
          setManageChapters([]);
        }
        await onReloadCatalogue?.();
        onNotice?.({ type: "success", text: `Deleted subject "${deleteTarget.label}".` });
      } else if (deleteTarget.kind === "chapter") {
        await catalogueApi.deleteChapter(deleteTarget.id);
        await Promise.all([loadManageChapters(selectedSubjectId), onReloadCatalogue?.()]);
        onNotice?.({ type: "success", text: `Deleted chapter "${deleteTarget.label}".` });
      } else if (deleteTarget.kind === "topic") {
        await catalogueApi.removeChapterTopic(deleteTarget.chapterId, deleteTarget.slug);
        await Promise.all([loadManageChapters(selectedSubjectId), onReloadCatalogue?.()]);
        onNotice?.({ type: "success", text: `Removed topic "${deleteTarget.label}".` });
      }
      setDeleteTarget(null);
    } catch (err) {
      const msg = getErrorMessage(err, "Delete failed");
      setDeleteError(msg);
      onNotice?.({ type: "error", text: msg });
    } finally {
      setDeletingItem(false);
    }
  };

  const subjectOptions = useMemo(
    () => subjects.map((s) => ({ value: s._id, label: s.name, sublabel: s.code })),
    [subjects]
  );

  const stats = overview?.stats;

  return (
    <div className="space-y-4">
      {/* Platform Overview KPI Strip */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-extrabold text-[#0B1A4A] sm:text-lg">
              Platform Command Center
            </h2>
          </div>
          <Button
            size="xs"
            variant="outline"
            loading={loadingOverview}
            loadingText="Refreshing..."
            onClick={loadOverview}
          >
            Refresh
          </Button>
        </div>

        {loadingOverview && !stats ? (
          <div className="flex items-center justify-center py-6">
            <Spinner className="h-6 w-6 text-blue-600" />
          </div>
        ) : stats ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Users", val: stats.totalUsers, cls: "bg-[#0B1A4A] text-white" },
              { label: "Approved Qs", val: stats.approvedQuestions, cls: "bg-emerald-50 text-emerald-800 border border-emerald-200" },
              { label: "Draft / Review", val: stats.draftQuestions, cls: "bg-amber-50 text-amber-900 border border-amber-200" },
              { label: "Total Tests", val: stats.totalTests, cls: "bg-blue-50 text-blue-800 border border-blue-200" },
              { label: "Attempts", val: stats.totalAttempts, cls: "bg-slate-50 text-slate-800 border border-slate-200" },
              { label: "Pending Grade", val: stats.pendingManualGrading, cls: "bg-purple-50 text-purple-800 border border-purple-200" },
            ].map((kpi) => (
              <div key={kpi.label} className={`rounded-2xl p-3.5 ${kpi.cls}`}>
                <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                  {kpi.label}
                </p>
                <p className="mt-1 text-2xl font-extrabold">{kpi.val ?? 0}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        <Chip active={subTab === "users"} onClick={() => setSubTab("users")}>
          Users &amp; Roles
        </Chip>
        <Chip active={subTab === "syllabus"} onClick={() => setSubTab("syllabus")}>
          Syllabus Manager
        </Chip>
        <Chip active={subTab === "logs"} onClick={() => setSubTab("logs")}>
          Recent Activity
        </Chip>
      </div>

      {/* SUBTAB 1: USERS & ROLES */}
      {subTab === "users" && (
        <SectionCard
          title="Users & Access Control"
          subtitle="Promote reviewers, manage roles, or suspend accounts"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name, username, or email..."
                className={`${inputCls} pl-10`}
              />
            </div>
            <PopupSelect
              value={roleFilter}
              onChange={setRoleFilter}
              options={ROLE_FILTER_OPTIONS}
              placeholder="All Roles"
            />
          </div>

          {usersLoading ? (
            <div className="flex items-center justify-center py-10">
              <Spinner className="h-7 w-7 text-blue-600" />
            </div>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No users found.</p>
          ) : (
            <div className="space-y-2.5">
              {users.map((u) => {
                const isSelf = String(u._id) === String(currentUserId);
                const isBusy = busyUserId === u._id;
                const isActive = u.status === "ACTIVE";

                return (
                  <div
                    key={u._id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-extrabold text-[#0B1A4A]">
                          {u.fullName}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">@{u.username}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {u.status}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">
                            You
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {u.email} • {u.gamification?.totalPoints ?? 0} pts • Joined{" "}
                        {formatDateIST(u.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                      <div className="w-36">
                        <PopupSelect
                          value={u.role}
                          disabled={isBusy || isSelf}
                          loading={isBusy}
                          onChange={(nextRole) => handleRoleChange(u._id, nextRole)}
                          options={ROLE_OPTIONS}
                        />
                      </div>
                      {!isSelf && (
                        <Button
                          size="xs"
                          variant={isActive ? "danger" : "success"}
                          disabled={isBusy}
                          onClick={() =>
                            setStatusConfirm({
                              user: u,
                              nextStatus: isActive ? "SUSPENDED" : "ACTIVE",
                            })
                          }
                        >
                          {isActive ? "Suspend" : "Activate"}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      {/* SUBTAB 2: SYLLABUS MANAGER */}
      {subTab === "syllabus" && (
        <SectionCard
          title="Syllabus Manager"
          subtitle="Inspect and clean up subjects, chapters, and topics"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <PopupSelect
                label="Select Subject to Manage"
                value={selectedSubjectId}
                onChange={setSelectedSubjectId}
                options={subjectOptions}
                placeholder="Choose a subject..."
                searchable
              />
            </div>
            {selectedSubjectId && (
              <Button
                size="sm"
                variant="danger"
                icon={TrashIcon}
                onClick={() => {
                  const sub = subjects.find((s) => s._id === selectedSubjectId);
                  setDeleteTarget({
                    kind: "subject",
                    id: selectedSubjectId,
                    label: sub?.name || "Subject",
                  });
                }}
              >
                Delete Subject
              </Button>
            )}
          </div>

          {selectedSubjectId && (
            loadingChapters ? (
              <div className="flex items-center justify-center py-8">
                <Spinner className="h-6 w-6 text-blue-600" />
              </div>
            ) : manageChapters.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No chapters in this subject yet.
              </p>
            ) : (
              <div className="space-y-2.5 pt-2">
                {manageChapters.map((ch) => (
                  <div
                    key={ch._id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#0B1A4A]">{ch.title}</p>
                        <p className="text-xs text-slate-500">
                          {[
                            ch.classLevels?.length ? `Class ${ch.classLevels.join("/")}` : "",
                            ch.term ? ch.term.replace("_", " ") : "",
                            `${ch.topics?.length || 0} topics`,
                          ]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {manageChapters.length > 1 && (
                          <>
                            <select
                              aria-label={`Merge ${ch.title} into`}
                              value={mergeTargetByChapter[ch._id] || ""}
                              onChange={(e) =>
                                setMergeTargetByChapter((prev) => ({
                                  ...prev,
                                  [ch._id]: e.target.value,
                                }))
                              }
                              className="rounded-xl border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                            >
                              <option value="">Merge into...</option>
                              {manageChapters
                                .filter((other) => other._id !== ch._id)
                                .map((other) => (
                                  <option key={other._id} value={other._id}>
                                    {other.title}
                                  </option>
                                ))}
                            </select>
                            {mergeTargetByChapter[ch._id] && (
                              <Button
                                size="xs"
                                variant="outline"
                                loading={mergingChapterId === ch._id}
                                loadingText="Merging..."
                                onClick={async () => {
                                  setMergingChapterId(ch._id);
                                  try {
                                    const res = await catalogueApi.mergeChapter(
                                      ch._id,
                                      mergeTargetByChapter[ch._id]
                                    );
                                    await Promise.all([
                                      loadManageChapters(selectedSubjectId),
                                      onReloadCatalogue?.(),
                                    ]);
                                    const d = res?.data || {};
                                    onNotice?.({
                                      type: "success",
                                      text: `Merged "${ch.title}" (${d.movedQuestions ?? 0} Qs, ${d.updatedBlueprints ?? 0} Blueprints moved).`,
                                    });
                                  } catch (err) {
                                    onNotice?.({
                                      type: "error",
                                      text: getErrorMessage(err, "Merge failed"),
                                    });
                                  } finally {
                                    setMergingChapterId("");
                                  }
                                }}
                              >
                                Merge
                              </Button>
                            )}
                          </>
                        )}
                        <Button
                          size="xs"
                          variant="ghost"
                          icon={TrashIcon}
                          className="text-red-600 hover:bg-red-50"
                          onClick={() =>
                            setDeleteTarget({
                              kind: "chapter",
                              id: ch._id,
                              label: ch.title,
                            })
                          }
                        >
                          Delete Chapter
                        </Button>
                      </div>
                    </div>

                    {ch.topics?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ch.topics.map((t) => (
                          <span
                            key={t.slug}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
                          >
                            <span>{t.title}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "topic",
                                  chapterId: ch._id,
                                  slug: t.slug,
                                  label: t.title,
                                })
                              }
                              aria-label={`Remove topic ${t.title}`}
                              className="text-slate-400 hover:text-red-600"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </SectionCard>
      )}

      {/* SUBTAB 3: RECENT AUDIT LOGS */}
      {subTab === "logs" && (
        <SectionCard
          title="Recent Admin Activity"
          subtitle="Latest 15 audited actions across the platform"
        >
          {overview?.recentLogs?.length > 0 ? (
            <div className="space-y-2">
              {overview.recentLogs.map((log) => (
                <div
                  key={log._id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-bold text-blue-700">
                      {log.action}
                    </span>
                    <span className="font-semibold text-slate-700">
                      {log.actorId?.fullName || "System"}
                    </span>
                    <span className="text-slate-500">({log.resourceType})</span>
                  </div>
                  <span className="text-slate-400">{formatDateIST(log.createdAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-slate-500">No recent activity logs.</p>
          )}
        </SectionCard>
      )}

      {/* User Status Confirmation Modal */}
      <Modal
        open={Boolean(statusConfirm)}
        onClose={() => setStatusConfirm(null)}
        title={
          statusConfirm?.nextStatus === "SUSPENDED" ? "Suspend User Account?" : "Reactivate User?"
        }
        subtitle={statusConfirm?.user?.email || ""}
        icon={statusConfirm?.nextStatus === "SUSPENDED" ? AlertTriangleIcon : CheckCircleIcon}
        tone={statusConfirm?.nextStatus === "SUSPENDED" ? "red" : "green"}
        footer={
          <>
            <Button variant="outline" onClick={() => setStatusConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant={statusConfirm?.nextStatus === "SUSPENDED" ? "danger" : "success"}
              loading={Boolean(statusConfirm && busyUserId === statusConfirm.user._id)}
              onClick={handleConfirmStatusChange}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {statusConfirm?.nextStatus === "SUSPENDED"
            ? `${statusConfirm?.user?.fullName} will be immediately blocked from logging in or taking tests.`
            : `${statusConfirm?.user?.fullName} will regain normal access to Qurix.`}
        </p>
      </Modal>

      {/* Syllabus Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => { if (!deletingItem) { setDeleteTarget(null); setDeleteError(""); } }}
        title={`Delete ${deleteTarget?.kind || "item"}?`}
        subtitle={deleteTarget?.label || ""}
        icon={TrashIcon}
        tone="red"
        footer={
          <>
            <Button variant="outline" disabled={deletingItem} onClick={() => { setDeleteTarget(null); setDeleteError(""); }}>
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={TrashIcon}
              loading={deletingItem}
              loadingText="Deleting..."
              onClick={handleConfirmDeleteSyllabus}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete <b>{deleteTarget?.label}</b>? Items still referenced by
          existing questions, passages, or blueprints are protected by the server.
        </p>
        {deleteError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {deleteError}
          </div>
        )}
      </Modal>
    </div>
  );
}
