import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { authApi } from "../services/auth.api.js";
import { AUTH_EXPIRED_EVENT } from "../services/api.js";

const AuthContext = createContext(null);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const normalizeClientRole = (role) => {
  if (!role) return null;
  if (role === "REVIEWER") return "TEACHER";
  return role;
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);

  const normalizeUser = (raw) => {
    if (!raw) return null;
    const role = normalizeClientRole(raw.role);
    return {
      ...raw,
      role,
      permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
    };
  };

  const fetchProfile = useCallback(async () => {
    setConnectionError(false);
    // Retry up to 2 times on transient network / Render cold-start 5xx errors
    // so a temporary blip never kicks an authenticated user to /login.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const res = await authApi.me();
        setUser(normalizeUser(res?.data?.user || null));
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
    const u = normalizeUser(res?.data?.user || null);
    setUser(u);
    setConnectionError(false);
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const u = normalizeUser(res?.data?.user || null);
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

  const role = normalizeClientRole(user?.role);
  const permissions = useMemo(
    () => (Array.isArray(user?.permissions) ? user.permissions : []),
    [user?.permissions]
  );

  const isSuperAdmin = role === "SUPER_ADMIN";
  const isAdmin = role === "ADMIN" || isSuperAdmin;
  const isTeacher = isAdmin || role === "TEACHER";
  // Backward-compatible alias for existing components checking isReviewer
  const isReviewer = isTeacher;

  const can = useCallback(
    (perm) => {
      if (!user) return false;
      if (isSuperAdmin) return true;
      return permissions.includes(perm);
    },
    [user, isSuperAdmin, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        permissions,
        can,
        loading,
        connectionError,
        isAuthenticated: Boolean(user),
        isSuperAdmin,
        isAdmin,
        isTeacher,
        isReviewer,
        login,
        register,
        logout,
        refreshProfile: fetchProfile,
        refreshUser: fetchProfile,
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
