import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authApi } from "../services/auth.api.js";
import { AUTH_EXPIRED_EVENT } from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await authApi.me();
      setUser(res?.data?.user || null);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        setUser(null);
      }
      // On transient network/5xx errors, keep existing in-memory session state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Always verify session via HttpOnly cookies on app boot (auto-refreshes if accessToken expired)
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setLoading(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, []);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const u = res?.data?.user || null;
    setUser(u);
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const u = res?.data?.user || null;
    setUser(u);
    return u;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore network error during logout
    } finally {
      setUser(null);
    }
  };

  const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
  const isReviewer = isAdmin || user?.role === "REVIEWER";

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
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
