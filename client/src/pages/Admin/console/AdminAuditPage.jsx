import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext.jsx";
import { useToast } from "../../../context/ToastContext.jsx";
import { adminApi } from "../../../services/admin.api.js";
import { formatDateIST, getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Input,
  Skeleton,
  EmptyState,
  ErrorState,
} from "../../../components/ui/index.js";
import { ClipboardCheckIcon, DownloadIcon } from "../../../components/ui/Icons.jsx";

export default function AdminAuditPage() {
  const { isSuperAdmin } = useAuth();
  const toast = useToast();

  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchLogs = useCallback(() => {
    setLoading(true);
    setError("");
    const params = { page, limit: 25 };
    if (actionFilter.trim()) params.action = actionFilter.trim();
    if (entityFilter.trim()) params.entityType = entityFilter.trim();

    adminApi
      .listAuditLogs(params)
      .then((res) => {
        setLogs(res?.data?.logs || []);
        setMeta(res?.meta || { page, totalPages: 1, total: res?.data?.logs?.length || 0 });
      })
      .catch((err) => setError(getErrorMessage(err, "Could not load audit logs")))
      .finally(() => setLoading(false));
  }, [page, actionFilter, entityFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleExportCsv = () => {
    const query = new URLSearchParams({ format: "csv" });
    if (actionFilter.trim()) query.set("action", actionFilter.trim());
    if (entityFilter.trim()) query.set("entityType", entityFilter.trim());
    const base = import.meta.env.VITE_API_BASE_URL || "/api/v1";
    window.open(`${base}/admin/audit-logs?${query.toString()}`, "_blank", "noopener");
    toast.info("Downloading audit logs CSV...");
  };

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">Audit Log</h1>
          <p className="mt-1 text-sm text-fg-muted">
            Tamper-evident record of role changes, approvals, settings updates, and moderation actions.
          </p>
        </div>

        {isSuperAdmin && (
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<DownloadIcon className="h-4 w-4" />}
            onClick={handleExportCsv}
          >
            Export CSV
          </Button>
        )}
      </div>

      <Card className="grid gap-3 sm:grid-cols-2">
        <Input
          type="text"
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
          placeholder="Filter by action (e.g. USER_ROLE_UPDATED)"
        />
        <Input
          type="text"
          value={entityFilter}
          onChange={(e) => {
            setPage(1);
            setEntityFilter(e.target.value);
          }}
          placeholder="Filter by entity (e.g. User, Question, Settings)"
        />
      </Card>

      {error && (
        <ErrorState title="Could not load audit logs" description={error} onRetry={fetchLogs} />
      )}

      {loading ? (
        <Card className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-12 w-full" />
          ))}
        </Card>
      ) : logs.length === 0 ? (
        <Card>
          <EmptyState
            icon={<ClipboardCheckIcon className="h-7 w-7" />}
            title="No audit entries found"
            description="Audit records appear automatically when staff actions occur."
          />
        </Card>
      ) : (
        <Card padded={false} className="divide-y divide-border overflow-hidden">
          {logs.map((log) => {
            const isOpen = expandedId === log._id;
            return (
              <div key={log._id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary">{log.action}</Badge>
                    {log.entityType && <Badge tone="neutral">{log.entityType}</Badge>}
                    <span className="text-xs font-semibold text-fg">
                      {log.actorId?.fullName || log.actorId?.username || "System"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-fg-muted">
                      {formatDateIST(log.createdAt)}
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => setExpandedId(isOpen ? null : log._id)}
                    >
                      {isOpen ? "Hide JSON" : "Inspect"}
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-surface-2 p-3">
                      <p className="mb-1 text-[11px] font-bold uppercase text-fg-muted">
                        Before
                      </p>
                      <pre className="max-h-48 overflow-auto text-[11px] text-fg">
                        {JSON.stringify(log.before ?? null, null, 2)}
                      </pre>
                    </div>
                    <div className="rounded-xl border border-border bg-surface-2 p-3">
                      <p className="mb-1 text-[11px] font-bold uppercase text-fg-muted">
                        After / Metadata
                      </p>
                      <pre className="max-h-48 overflow-auto text-[11px] text-fg">
                        {JSON.stringify(log.after ?? log.metadata ?? null, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 text-xs">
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
        </Card>
      )}
    </div>
  );
}
