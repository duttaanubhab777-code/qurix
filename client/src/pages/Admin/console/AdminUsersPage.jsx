import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { adminApi } from "../../../services/admin.api.js";
import { formatDateIST, getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Input,
  Avatar,
  Sheet,
  Skeleton,
  EmptyState,
  ErrorState,
  ConfirmDialog,
  PopupSelect,
} from "../../../components/ui/index.js";
import { UserIcon, ShieldCheckIcon, LogOutIcon } from "../../../components/ui/Icons.jsx";

const ROLE_FILTER_OPTIONS = [
  { value: "", label: "All Roles" },
  { value: "STUDENT", label: "Student" },
  { value: "TEACHER", label: "Teacher" },
  { value: "ADMIN", label: "Admin" },
  { value: "SUPER_ADMIN", label: "Super Admin" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "ACTIVE", label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
];

const ROLE_CONSEQUENCES = {
  STUDENT: "Removes all console, grading, and authoring permissions. Active sessions are revoked.",
  TEACHER: "Grants Question Studio, Imports, Passages, and Manual Grading access. Active sessions are revoked.",
  ADMIN: "Grants full review approval, catalogue, exam/blueprint, and user moderation access (below Super Admin). Active sessions are revoked.",
  SUPER_ADMIN: "Grants unrestricted platform control including Settings, Audit CSV export, and Admin management. Active sessions are revoked.",
};

const ROLE_RANK = { STUDENT: 1, TEACHER: 2, ADMIN: 3, SUPER_ADMIN: 4 };

export default function AdminUsersPage() {
  const { user: currentUser, role: actorRole, isSuperAdmin } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [params] = useSearchParams();
  const [search, setSearch] = useState(() => params.get("q") || "");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkAction, setBulkAction] = useState(null); // "SUSPENDED" | "ACTIVE" | null
  const [bulkBusy, setBulkBusy] = useState(false);

  // Role change sheet
  const [roleTarget, setRoleTarget] = useState(null);
  const [nextRole, setNextRole] = useState("STUDENT");
  const [roleBusy, setRoleBusy] = useState(false);

  // Detail sheet
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeBusy, setRevokeBusy] = useState(false);

  const canManageTarget = (target) => {
    if (!target || String(target._id) === String(currentUser?._id)) return false;
    if (target.isProtectedSuperAdmin) return false;
    if (isSuperAdmin) return true;
    const myRank = ROLE_RANK[actorRole] || 0;
    const targetRank = ROLE_RANK[target.role] || 0;
    return myRank > targetRank;
  };

  const assignableRoleOptions = [
    { value: "STUDENT", label: "Student" },
    { value: "TEACHER", label: "Teacher" },
    ...(isSuperAdmin
      ? [
          { value: "ADMIN", label: "Admin" },
          { value: "SUPER_ADMIN", label: "Super Admin" },
        ]
      : []),
  ];

  const fetchUsers = useCallback(() => {
    setLoading(true);
    setError("");
    const params = { page, limit: 20 };
    if (search.trim()) params.search = search.trim();
    if (roleFilter) params.role = roleFilter;
    if (statusFilter) params.status = statusFilter;

    adminApi
      .listUsers(params)
      .then((res) => {
        setUsers(res?.data?.users || []);
        setMeta(res?.meta || { page, totalPages: 1, total: res?.data?.users?.length || 0 });
        setSelectedIds([]);
      })
      .catch((err) => setError(getErrorMessage(err, "Could not load users")))
      .finally(() => setLoading(false));
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkStatus = async () => {
    if (!bulkAction || selectedIds.length === 0) return;
    setBulkBusy(true);
    let ok = 0;
    let failed = 0;
    for (const id of selectedIds) {
      try {
        await adminApi.updateUserStatus(id, bulkAction);
        ok += 1;
      } catch {
        failed += 1;
      }
    }
    setBulkBusy(false);
    setBulkAction(null);
    if (ok > 0) toast.success(`Updated ${ok} user(s) to ${bulkAction}.`);
    if (failed > 0) toast.error(`${failed} user(s) could not be updated.`);
    fetchUsers();
  };

  const handleRoleChangeConfirm = async () => {
    if (!roleTarget) return;
    setRoleBusy(true);
    try {
      await adminApi.updateUserRole(roleTarget._id, nextRole);
      toast.success(`${roleTarget.fullName} is now ${nextRole.replace("_", " ")}.`);
      setRoleTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update user role"));
    } finally {
      setRoleBusy(false);
    }
  };

  const openDetail = async (u) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailData(null);
    try {
      const res = await adminApi.getUserDetail(u._id);
      setDetailData(res?.data || { user: u });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not load user detail"));
      setDetailData({ user: u });
    } finally {
      setDetailLoading(false);
    }
  };

  const handleForceLogout = async () => {
    if (!revokeTarget) return;
    setRevokeBusy(true);
    try {
      await adminApi.revokeUserSessions(revokeTarget._id);
      toast.success(`All sessions revoked for ${revokeTarget.fullName}.`);
      setRevokeTarget(null);
      if (detailOpen && detailData?.user?._id === revokeTarget._id) {
        openDetail(revokeTarget);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not revoke sessions"));
    } finally {
      setRevokeBusy(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">Users</h1>
          <p className="mt-1 text-sm text-fg-muted">
            {meta.total ?? users.length} accounts. Tap a name for details.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">{selectedIds.length} selected</Badge>
            <Button
              size="sm"
              variant="danger"
              onClick={() => setBulkAction("SUSPENDED")}
            >
              Suspend Selected
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setBulkAction("ACTIVE")}
            >
              Reactivate
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <Input
          type="search"
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="Search by name, username, or email..."
        />
        {[
          [ROLE_FILTER_OPTIONS, roleFilter, setRoleFilter, "Filter by role"],
          [STATUS_FILTER_OPTIONS, statusFilter, setStatusFilter, "Filter by status"],
        ].map(([options, value, setValue, name]) => (
          <div key={name} role="group" aria-label={name} className="flex flex-wrap gap-1.5">
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                aria-pressed={value === o.value}
                onClick={() => {
                  setPage(1);
                  setValue(o.value);
                }}
                className={`min-h-9 rounded-full border px-3 text-xs font-bold transition-colors ${
                  value === o.value ? "border-primary bg-primary text-primary-fg" : "border-line bg-surface text-fg-muted"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        ))}
      </div>

      {error && (
        <ErrorState title="Could not load users" description={error} onRetry={fetchUsers} />
      )}

      {loading ? (
        <Card className="space-y-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-12 w-full" />
          ))}
        </Card>
      ) : users.length === 0 ? (
        <Card>
          <EmptyState
            icon={<UserIcon className="h-7 w-7" />}
            title="No matching users"
            description="Try adjusting your search or role/status filters."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          <ul className="grid gap-3 xl:grid-cols-2">
            {users.map((u, i) => {
              const manageable = canManageTarget(u);
              const suspended = u.status === "SUSPENDED";
              return (
                <li
                  key={u._id}
                  style={{ "--i": i }}
                  className={`qx-in min-w-0 space-y-3 rounded-2xl border bg-surface p-4 ${
                    selectedIds.includes(u._id) ? "border-primary" : "border-line"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Avatar name={u.fullName} size="md" />
                    <button type="button" onClick={() => openDetail(u)} className="min-w-0 flex-1 text-left">
                      <span className="block font-bold text-fg break-words">{u.fullName}</span>
                      <span className="block text-xs text-fg-muted break-all">@{u.username}</span>
                      <span className="block text-xs text-fg-muted break-all">{u.email}</span>
                    </button>
                    <input
                      type="checkbox"
                      disabled={!manageable}
                      checked={selectedIds.includes(u._id)}
                      onChange={() => toggleSelect(u._id)}
                      aria-label={`Select ${u.fullName}`}
                      className="h-5 w-5 shrink-0"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={{ SUPER_ADMIN: "danger", ADMIN: "primary", TEACHER: "success" }[u.role] || "neutral"}>
                      {u.role.replace("_", " ")}
                    </Badge>
                    <Badge tone={suspended ? "danger" : "success"}>{u.status || "ACTIVE"}</Badge>
                    {u.isProtectedSuperAdmin && <Badge tone="warning">ENV Protected</Badge>}
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" className="flex-1" onClick={() => openDetail(u)}>
                      Details
                    </Button>
                    {manageable && (
                      <Button
                        size="sm"
                        variant="soft"
                        className="flex-1"
                        onClick={() => {
                          setRoleTarget(u);
                          setNextRole(u.role);
                        }}
                      >
                        Change Role
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Server Pagination */}
          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
              <span className="text-fg-muted">
                Page {meta.page} of {meta.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Role Change Consequences Sheet */}
      <Sheet
        open={Boolean(roleTarget)}
        onClose={() => !roleBusy && setRoleTarget(null)}
        title={`Change Role — ${roleTarget?.fullName || ""}`}
      >
        <div className="space-y-4">
          <PopupSelect
            label="Target Role"
            value={nextRole}
            onChange={setNextRole}
            options={assignableRoleOptions}
          />
          <div className="rounded-xl border border-warning/40 bg-warning-soft p-3 text-xs text-fg">
            <p className="font-bold text-warning">Consequences</p>
            <p className="mt-1 text-fg-muted">
              {ROLE_CONSEQUENCES[nextRole] || "Role permissions will update immediately."}
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={roleBusy}
              onClick={() => setRoleTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={roleBusy}
              disabled={!roleTarget || nextRole === roleTarget.role}
              onClick={handleRoleChangeConfirm}
            >
              Confirm Role Change
            </Button>
          </div>
        </div>
      </Sheet>

      {/* User Detail Sheet */}
      <Sheet
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailData?.user?.fullName || "User Details"}
      >
        {detailLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : detailData?.user ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface-2 p-3.5">
              <div>
                <p className="font-bold text-fg">{detailData.user.fullName}</p>
                <p className="text-xs text-fg-muted break-all">
                  @{detailData.user.username} • {detailData.user.email}
                </p>
              </div>
              <Badge tone="primary">{detailData.user.role}</Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                <p className="text-lg font-extrabold text-fg">
                  {detailData.user.gamification?.totalPoints ?? 0}
                </p>
                <p className="text-[11px] text-fg-muted">Points</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                <p className="text-lg font-extrabold text-fg">
                  {detailData.counts?.attempts ?? detailData.attemptsCount ?? 0}
                </p>
                <p className="text-[11px] text-fg-muted">Attempts</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-2 p-2.5">
                <p className="text-lg font-extrabold text-fg">
                  {detailData.sessions?.length ?? 0}
                </p>
                <p className="text-[11px] text-fg-muted">Active Sessions</p>
              </div>
            </div>

            {detailData.sessions?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-fg-muted">
                  Recent Sessions
                </p>
                <div className="max-h-40 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                  {detailData.sessions.map((s, idx) => (
                    <div key={s._id || idx} className="px-3 py-2 text-xs">
                      <p className="truncate font-semibold text-fg">
                        {s.userAgent || "Web Session"}
                      </p>
                      <p className="text-fg-muted">
                        {s.ipAddress || "Unknown IP"} • {formatDateIST(s.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {canManageTarget(detailData.user) && (
              <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<LogOutIcon className="h-4 w-4" />}
                  onClick={() => setRevokeTarget(detailData.user)}
                >
                  Force Logout
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Sheet>

      <ConfirmDialog
        open={Boolean(bulkAction)}
        onClose={() => setBulkAction(null)}
        onConfirm={handleBulkStatus}
        loading={bulkBusy}
        tone={bulkAction === "SUSPENDED" ? "danger" : "primary"}
        title={
          bulkAction === "SUSPENDED"
            ? `Suspend ${selectedIds.length} selected user(s)?`
            : `Reactivate ${selectedIds.length} selected user(s)?`
        }
        description="Suspended users immediately lose access and their active sessions are revoked."
        confirmLabel={bulkAction === "SUSPENDED" ? "Suspend" : "Reactivate"}
      />

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleForceLogout}
        loading={revokeBusy}
        tone="danger"
        title={`Force logout ${revokeTarget?.fullName || "user"}?`}
        description="This bumps tokenVersion and immediately invalidates all active browser sessions for this account."
        confirmLabel="Revoke All Sessions"
      />
    </div>
  );
}
