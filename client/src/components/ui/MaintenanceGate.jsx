import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import api, { MAINTENANCE_EVENT } from "../../services/api.js";

const POLL_MS = 30000;
// Admins must still be able to sign in while the app is closed
const OPEN_PATHS = ["/login", "/forgot-password"];

export default function MaintenanceGate({ children }) {
  const { isAdmin, isAuthenticated, loading, logout } = useAuth();
  const { pathname } = useLocation();
  const [state, setState] = useState({ on: false, message: "" });
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const res = await api.get("/health/maintenance");
      const data = res?.data?.data;
      setState({ on: Boolean(data?.maintenanceMode), message: data?.maintenanceMessage || "" });
    } catch {
      // Keep the last known state if the check itself fails
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check, pathname]);

  useEffect(() => {
    const timer = window.setInterval(check, POLL_MS);
    window.addEventListener(MAINTENANCE_EVENT, check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(MAINTENANCE_EVENT, check);
      window.removeEventListener("focus", check);
    };
  }, [check]);

  if (!state.on || loading) return children;

  if (isAdmin) {
    return (
      <>
        <p role="status" className="bg-warning-soft px-4 py-2 text-center text-xs font-bold text-warning">
          Maintenance mode is on. You can still use the app because you are an admin.
        </p>
        {children}
      </>
    );
  }

  if (OPEN_PATHS.includes(pathname)) return children;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center text-fg">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-24 w-24 animate-spin text-primary [animation-duration:8s] motion-reduce:animate-none">
        <circle cx="12" cy="12" r="3.5" />
        <circle cx="12" cy="12" r="7" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" />
      </svg>
      <h1 className="font-display text-2xl font-extrabold">Maintenance in progress</h1>
      <p className="max-w-sm text-sm text-muted">{state.message}</p>
      <button type="button" onClick={check} disabled={checking} className="min-h-11 rounded-full bg-primary px-6 text-sm font-bold text-primary-fg">
        {checking ? "Checking…" : "Check again"}
      </button>
      {isAuthenticated ? (
        <button type="button" onClick={logout} className="min-h-11 text-sm font-bold text-muted">Log out</button>
      ) : (
        <Link to="/login" className="text-sm font-bold text-muted underline">Admin sign in</Link>
      )}
    </main>
  );
}
