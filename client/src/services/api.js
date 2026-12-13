import axios from "axios";
import { clearAllCache, invalidateCache } from "../utils/queryCache.js";

export const AUTH_EXPIRED_EVENT = "qurix:auth-expired";
export const MAINTENANCE_EVENT = "qurix:maintenance-check";

// Clean up any legacy localStorage auth keys from older builds
try {
  localStorage.removeItem("qurix_access_token");
  localStorage.removeItem("qurix_refresh_token");
  localStorage.removeItem("qurix_user_cache");
} catch {
  // ignore storage errors
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  withCredentials: true,
  timeout: 45000,
  headers: {
    "Content-Type": "application/json",
  },
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error) => {
  failedQueue.forEach((p) => {
    if (error) p.reject(error);
    else p.resolve();
  });
  failedQueue = [];
};

const isAuthRejection = (err) => {
  const status = err?.response?.status;
  return status === 401 || status === 403;
};

api.interceptors.response.use(
  (response) => {
    const method = String(response?.config?.method || "get").toLowerCase();
    const url = String(response?.config?.url || "");
    if (url.includes("/auth/logout")) {
      clearAllCache();
    } else if (method !== "get" && !url.includes("/auth/refresh")) {
      // Mark cached entries stale after any mutation so next revisit stays instant AND refreshes
      invalidateCache();
    }
    // Re-check at once when an admin saves platform settings
    if (method !== "get" && url.includes("/admin/settings")) {
      window.dispatchEvent(new CustomEvent(MAINTENANCE_EVENT));
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 503 && JSON.stringify(error.response.data || {}).includes("MAINTENANCE_MODE")) {
      window.dispatchEvent(new CustomEvent(MAINTENANCE_EVENT));
    }
    if (
      originalRequest &&
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/register") &&
      !originalRequest.url?.includes("/auth/refresh") &&
      !originalRequest.url?.includes("/auth/logout")
    ) {
      if (isRefreshing) {
        originalRequest._retry = true;
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(() => api(originalRequest));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Pure HttpOnly Secure cookie refresh — browser attaches refreshToken cookie automatically
        await axios.post(
          `${api.defaults.baseURL}/auth/refresh`,
          {},
          { withCredentials: true, timeout: 30000 }
        );
        processQueue(null);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError);
        if (isAuthRejection(refreshError)) {
          clearAllCache();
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
