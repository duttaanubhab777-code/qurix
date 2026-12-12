import api from "./api.js";

export const adminApi = {
  getOverview: () => api.get("/admin/overview").then((r) => r.data),
  getStats: () => api.get("/admin/stats").then((r) => r.data),
  getReviewStats: () => api.get("/admin/review-stats").then((r) => r.data),

  listUsers: (params = {}) => api.get("/admin/users", { params }).then((r) => r.data),
  getUserDetail: (id) => api.get(`/admin/users/${id}`).then((r) => r.data),
  updateUser: (id, payload) =>
    api.patch(`/admin/users/${id}`, payload).then((r) => r.data),
  updateUserRole: (id, role) =>
    api.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data),
  updateUserStatus: (id, status) =>
    api.patch(`/admin/users/${id}/status`, { status }).then((r) => r.data),
  revokeUserSessions: (id) =>
    api.post(`/admin/users/${id}/revoke-sessions`, {}).then((r) => r.data),

  listAuditLogs: (params = {}) =>
    api.get("/admin/audit-logs", { params }).then((r) => r.data),

  getSettings: () => api.get("/admin/settings").then((r) => r.data),
  updateSettings: (payload) =>
    api.put("/admin/settings", payload).then((r) => r.data),

  getUsersCsvUrl: (params = {}) => {
    const qs = new URLSearchParams({ ...params, format: "csv" }).toString();
    return `${api.defaults.baseURL || "/api/v1"}/admin/users?${qs}`;
  },
  getResultsCsvUrl: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return `${api.defaults.baseURL || "/api/v1"}/admin/results/export${qs ? `?${qs}` : ""}`;
  },
  getTestAnalytics: (testId) => api.get(`/analytics/tests/${testId}`),
  seedOfficialSyllabus: () => api.post("/admin/seed-syllabus").then((r) => r.data),
};
