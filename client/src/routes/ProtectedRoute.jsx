import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const STAFF_ROLES = new Set(["TEACHER", "ADMIN", "SUPER_ADMIN"]);

export default function ProtectedRoute({ children, allowUnboarded = false }) {
  const { user, isAuthenticated, loading, connectionError, refreshProfile } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  if (connectionError && !isAuthenticated) {
    return (
      <div className="mx-auto my-12 max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs space-y-3">
        <p className="text-base font-bold text-[#0B1A4A]">Server is waking up</p>
        <p className="text-xs text-slate-500">
          Your session is safe. Tap below to reconnect without logging in again.
        </p>
        <button
          type="button"
          onClick={() => refreshProfile()}
          className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
        >
          Reconnect
        </button>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Mandatory onboarding gate for STUDENT accounts without onboarding.completedAt.
  // Staff bypass; never block /welcome itself or an in-progress /test/:attemptId runner.
  const isStudent = user?.role === "STUDENT";
  const isOnboarded = Boolean(user?.onboarding?.completedAt);
  const isExemptPath =
    allowUnboarded ||
    location.pathname === "/welcome" ||
    location.pathname.startsWith("/test/");

  if (isStudent && !isOnboarded && !isExemptPath && !STAFF_ROLES.has(user?.role)) {
    return <Navigate to="/welcome" state={{ from: location }} replace />;
  }

  return children ?? <Outlet />;
}
