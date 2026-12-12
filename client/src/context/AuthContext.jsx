import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authApi } from "../services/auth.api.js";
import { tokenStore, AUTH_EXPIRED_EVENT } from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => tokenStore.getCachedUser());
  const [loading, setLoading] = useState(() =>
    Boolean(tokenStore.getAccess() || tokenStore.getRefresh())
  );

  const fetchProfile = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      const nextUser = res?.data?.user || null;
      setUser(nextUser);
      tokenStore.setCachedUser(nextUser);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        tokenStore.clear();
        setUser(null);
      }
      // On network error / Render 502-504 cold start, keep cached user & tokens intact
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tokenStore.getAccess() || tokenStore.getRefresh()) {
      fetchProfile();
    } else {
      setLoading(false);
    }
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
    const { user: u, accessToken, refreshToken } = res.data;
    tokenStore.setTokens(accessToken, refreshToken);
    tokenStore.setCachedUser(u);
    setUser(u);
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const { user: u, accessToken, refreshToken } = res.data;
    tokenStore.setTokens(accessToken, refreshToken);
    tokenStore.setCachedUser(u);
    setUser(u);
    return u;
  };

  const logout = async () => {
    try {
      await authApi.logout(tokenStore.getRefresh());
    } catch {
      // ignore network error during logout
    } finally {
      tokenStore.clear();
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
