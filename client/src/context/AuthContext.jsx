import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { authApi } from "../services/auth.api.js";
import { AUTH_EXPIRED_EVENT } from "../services/api.js";
import { clearAllCache } from "../utils/queryCache.js";

const AuthContext = createContext(null);

// Non-sensitive UI profile snapshot (zero tokens/secrets — HttpOnly cookies remain sole auth authority).
// Hydrates logged-in UI on frame 1 so returning users never see a "Sign In" flash while /auth/me verifies.
export const UI_PROFILE_STORAGE_KEY = "qurix_ui_profile";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const normalizeClientRole = (role) => {
  if (!role) return null;
  if (role === "REVIEWER") return "TEACHER";
  return role;
};

const normalizeUser = (raw) => {
  if (!raw || typeof raw !== "object") return null;
  const role = normalizeClientRole(raw.role);
  return {
    ...raw,
    role,
    permissions: Array.isArray(raw.permissions) ? raw.permissions : [],
  };
};

const readUiProfileSnapshot = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(UI_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed._id) return null;
    return normalizeUser(parsed);
  } catch {
    return null;
  }
};

const writeUiProfileSnapshot = (user) => {
  if (typeof window === "undefined") return;
  try {
    if (!user || !(user._id || user.id)) {
      window.localStorage.removeItem(UI_PROFILE_STORAGE_KEY);
      return;
    }
    const uid = user._id || user.id;
    if (!uid) {
      window.localStorage.removeItem(UI_PROFILE_STORAGE_KEY);
      return;
    }
    const safeSnapshot = {
      _id: uid,
      id: uid,
      fullName: user.fullName || "",
      username: user.username || "",
      role: normalizeClientRole(user.role),
      avatarUrl: user.avatarUrl || null,
      permissions: Array.isArray(user.permissions) ? user.permissions : [],
      preferences: user.preferences || {},
      classLevels: Array.isArray(user.classLevels) ? user.classLevels : [],
      targetExamIds: Array.isArray(user.targetExamIds) ? user.targetExamIds : [],
      onboarding: user.onboarding || { completedAt: null, version: 1 },
    };
    window.localStorage.setItem(UI_PROFILE_STORAGE_KEY, JSON.stringify(safeSnapshot));
  } catch {
    // ignore storage quota / private-mode errors
  }
};

export const clearUiProfileSnapshot = () => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(UI_PROFILE_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readUiProfileSnapshot());
  // If we hydrated a warm UI snapshot, render authenticated UI immediately while /auth/me revalidates in background.
  const [loading, setLoading] = useState(() => !readUiProfileSnapshot());
  const [serverWaking, setServerWaking] = useState(false);
  const [connectionError, setConnectionError] = useState(false);

  const commitUser = useCallback((rawUser) => {
    const normalized = normalizeUser(rawUser);
    setUser(normalized);
    writeUiProfileSnapshot(normalized);
    return normalized;
  }, []);

  const fetchProfile = useCallback(async () => {
    setConnectionError(false);
    const wakeTimer =
      typeof window !== "undefined"
        ? window.setTimeout(() => setServerWaking(true), 1500)
        : null;

    try {
      // Retry up to 2 times on transient network / Render cold-start 5xx errors
      // so a temporary blip never kicks an authenticated user to /login.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const res = await authApi.me();
          commitUser(res?.data?.user || null);
          setConnectionError(false);
          setLoading(false);
          return;
        } catch (err) {
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            commitUser(null);
            clearAllCache();
            setConnectionError(false);
            setLoading(false);
            return;
          }
          if (attempt < 2) {
            setServerWaking(true);
            await sleep(1200 * (attempt + 1));
            continue;
          }
          // Transient network / server cold-start failure after retries
          setConnectionError(true);
          setLoading(false);
        }
      }
    } finally {
      if (wakeTimer !== null) window.clearTimeout(wakeTimer);
      setServerWaking(false);
    }
  }, [commitUser]);

  useEffect(() => {
    // Always verify session via HttpOnly cookies on app boot
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    const onExpired = () => {
      commitUser(null);
      clearAllCache();
      setConnectionError(false);
      setServerWaking(false);
      setLoading(false);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [commitUser]);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const u = commitUser(res?.data?.user || null);
    setConnectionError(false);
    setLoading(false);
    return u;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const u = commitUser(res?.data?.user || null);
    setConnectionError(false);
    setLoading(false);
    return u;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore network error during logout
    } finally {
      commitUser(null);
      clearAllCache();
      setConnectionError(false);
      setServerWaking(false);
      setLoading(false);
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
        serverWaking,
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
        updateUserLocal: commitUser,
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

export const useOptionalAuth = () => useContext(AuthContext);
