import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authApi } from "../services/auth.api.js";
import { tokenStore } from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await authApi.getMe();
      setUser(res?.data?.user || null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tokenStore.getAccess()) {
      fetchProfile();
    } else {
      setLoading(false);
    }
  }, [fetchProfile]);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const { user: u, accessToken, refreshToken } = res.data;
    tokenStore.setTokens(accessToken, refreshToken);
    setUser(u);
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const { user: u, accessToken, refreshToken } = res.data;
    tokenStore.setTokens(accessToken, refreshToken);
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
