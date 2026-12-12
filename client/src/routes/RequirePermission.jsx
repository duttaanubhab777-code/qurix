import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { Button } from "../components/ui/index.js";

/**
 * Permission-based route guard (§4.5).
 * Accepts `perm` (single permission string), `anyOf` (array of permission strings),
 * or falls back to requiring staff (`isTeacher`).
 */
export default function RequirePermission({ perm = null, anyOf = null, children }) {
  const {
    isAuthenticated,
    isTeacher,
    can,
    loading,
    connectionError,
    refreshProfile,
  } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
      </div>
    );
  }

  if (connectionError && !isAuthenticated) {
    return (
      <div className="mx-auto my-12 max-w-sm space-y-3 rounded-3xl border border-border bg-surface p-6 text-center shadow-xs">
        <p className="text-base font-bold text-fg">Server is waking up</p>
        <p className="text-xs text-fg-muted">
          Your session is safe. Tap below to reconnect without logging in again.
        </p>
        <Button type="button" variant="primary" size="sm" onClick={() => refreshProfile()}>
          Reconnect
        </Button>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  let allowed = isTeacher;
  if (perm) {
    allowed = can(perm);
  } else if (Array.isArray(anyOf) && anyOf.length > 0) {
    allowed = anyOf.some((p) => can(p));
  }

  if (!allowed) {
    return <Navigate to="/dashboard" replace />;
  }

  return children ?? <Outlet />;
}
