import axios from "axios";

const TOKEN_STORAGE_KEY = "qurix_access_token";
const REFRESH_STORAGE_KEY = "qurix_refresh_token";
const USER_CACHE_KEY = "qurix_user_cache";

export const AUTH_EXPIRED_EVENT = "qurix:auth-expired";

export const tokenStore = {
  getAccess: () => localStorage.getItem(TOKEN_STORAGE_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_STORAGE_KEY),
  setTokens: (accessToken, refreshToken) => {
    if (accessToken) localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_STORAGE_KEY, refreshToken);
  },
  getCachedUser: () => {
    try {
      const raw = localStorage.getItem(USER_CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setCachedUser: (user) => {
    try {
      if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
      else localStorage.removeItem(USER_CACHE_KEY);
    } catch {
      // ignore storage quota errors
    }
  },
  clear: () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_STORAGE_KEY);
    localStorage.removeItem(USER_CACHE_KEY);
  },
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  withCredentials: true,
  timeout: 45000,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = tokenStore.getAccess();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((p) => {
    if (error) p.reject(error);
    else p.resolve(token);
  });
  failedQueue = [];
};

const isAuthRejection = (err) => {
  const status = err?.response?.status;
  return status === 401 || status === 403;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (
      originalRequest &&
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/register") &&
      !originalRequest.url?.includes("/auth/refresh")
    ) {
      if (isRefreshing) {
        originalRequest._retry = true;
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = tokenStore.getRefresh();
        const { data } = await axios.post(
          `${api.defaults.baseURL}/auth/refresh`,
          refreshToken ? { refreshToken } : {},
          { withCredentials: true, timeout: 30000 }
        );
        const nextAccess = data?.data?.accessToken;
        const nextRefresh = data?.data?.refreshToken;
        const nextUser = data?.data?.user;
        if (!nextAccess) {
          throw new Error("Refresh did not return an access token");
        }
        tokenStore.setTokens(nextAccess, nextRefresh || refreshToken);
        if (nextUser) tokenStore.setCachedUser(nextUser);
        processQueue(null, nextAccess);
        originalRequest.headers.Authorization = `Bearer ${nextAccess}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Only log the user out if the server explicitly rejected the refresh token (401/403).
        // Never wipe tokens on transient 5xx, Render cold starts, or flaky mobile networks!
        if (isAuthRejection(refreshError)) {
          tokenStore.clear();
          window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
