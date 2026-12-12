import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authApi } from "../services/auth.api.js";
import { AUTH_EXPIRED_EVENT } from "../services/api.js";

const AuthContext = createContext(null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);

  const fetchProfile = useCallback(async () => {
    setConnectionError(false);
    // Retry up to 2 times on transient network / Render cold-start 5xx errors
    // so a temporary blip never kicks an authenticated user to /login.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const res = await authApi.me();
        setUser(res?.data?.user || null);
        setConnectionError(false);
        setLoading(false);
        return;
      } catch (err) {
        const status = err?.response?.status;
        if (status === 401 || status === 403) {
          setUser(null);
          setConnectionError(false);
          setLoading(false);
          return;
        }
        if (attempt < 2) {
          await sleep(1200 * (attempt + 1));
          continue;
        }
        // Transient network / server cold-start failure after retries
        setConnectionError(true);
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // Always verify session via HttpOnly cookies on app boot
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setConnectionError(false);
      setLoading(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const u = res?.data?.user || null;
    setUser(u);
    setConnectionError(false);
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const u = res?.data?.user || null;
    setUser(u);
    setConnectionError(false);
    return u;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore network error during logout
    } finally {
      setUser(null);
      setConnectionError(false);
    }
  };

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const isReviewer = isAdmin || user?.role === "REVIEWER";

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        connectionError,
        isAuthenticated: Boolean(user),
        isAdmin,
        isReviewer,
        login,
        register,
        logout,
        refreshProfile: fetchProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
};
