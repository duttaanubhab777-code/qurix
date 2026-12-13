import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext.jsx";
import { userApi } from "../services/user.api.js";

export const THEME_STORAGE_KEY = "qurix-theme";
export const VALID_THEMES = ["light", "dark"];
export const THEME_META_COLORS = {
  light: "#f4f7fb",
  dark: "#0b1020",
};

const ThemeContext = createContext(null);

export const getSystemPrefersDark = () => {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
};

const normalizeThemeValue = (raw) => {
  if (raw === "dark") return "dark";
  if (raw === "light") return "light";
  // Migrate any legacy "system" value once to an explicit light or dark mode
  return getSystemPrefersDark() ? "dark" : "light";
};

export const readStoredTheme = () => {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return normalizeThemeValue(raw);
  } catch {
    return "light";
  }
};

export const resolveTheme = (theme, prefersDark = getSystemPrefersDark()) => {
  if (theme === "dark") return "dark";
  if (theme === "light") return "light";
  return prefersDark ? "dark" : "light";
};

export const applyThemeToDocument = (resolvedTheme) => {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = resolvedTheme;
  root.style.colorScheme = resolvedTheme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      "content",
      THEME_META_COLORS[resolvedTheme] || THEME_META_COLORS.light
    );
  }
};

export function ThemeProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [theme, setThemeState] = useState(() => readStoredTheme());
  const syncedUserIdRef = useRef(null);

  const resolvedTheme = useMemo(
    () => (theme === "dark" ? "dark" : "light"),
    [theme]
  );

  // Sync <html data-theme> and <meta name="theme-color">
  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  // Sync <html lang> with user's preferred language
  useEffect(() => {
    if (typeof document === "undefined") return;
    const prefLang = user?.preferences?.language;
    document.documentElement.lang = prefLang === "BN" ? "bn" : "en";
  }, [user?.preferences?.language]);

  // Sync from server User.preferences.theme once per logged-in user
  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      syncedUserIdRef.current = null;
      return;
    }
    if (syncedUserIdRef.current === user._id) return;
    syncedUserIdRef.current = user._id;
    const serverTheme = user?.preferences?.theme;
    if (VALID_THEMES.includes(serverTheme) && serverTheme !== theme) {
      setThemeState(serverTheme);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, serverTheme);
      } catch {
        // ignore storage errors
      }
    }
  }, [isAuthenticated, user?._id, user?.preferences?.theme, theme]);

  const setTheme = useCallback(
    (nextTheme, { persistRemote = true } = {}) => {
      const normalized = nextTheme === "dark" ? "dark" : "light";

      const applyChange = () => {
        setThemeState(normalized);
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
        } catch {
          // ignore storage quota errors
        }
        applyThemeToDocument(normalized);
      };

      const motionMode =
        typeof document !== "undefined"
          ? document.documentElement.dataset.motion
          : "full";

      if (
        typeof document !== "undefined" &&
        typeof document.startViewTransition === "function" &&
        motionMode === "full"
      ) {
        try {
          document.startViewTransition(applyChange);
        } catch {
          applyChange();
        }
      } else {
        applyChange();
      }

      if (persistRemote && isAuthenticated) {
        userApi.updateProfile({ preferences: { theme: normalized } }).catch(() => {
          // Non-blocking preference sync
        });
      }
    },
    [isAuthenticated]
  );

  const cycleTheme = useCallback(() => {
    const next = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(next);
  }, [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({
      theme: resolvedTheme,
      resolvedTheme,
      isDark: resolvedTheme === "dark",
      setTheme,
      cycleTheme,
    }),
    [resolvedTheme, setTheme, cycleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      theme: "light",
      resolvedTheme: "light",
      isDark: false,
      setTheme: () => {},
      cycleTheme: () => {},
    };
  }
  return ctx;
};
