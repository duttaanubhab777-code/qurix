import api from "./api.js";

export const userApi = {
  getProfile: () => api.get("/users/profile").then((r) => r.data),
  updateProfile: (payload) => api.patch("/users/profile", payload).then((r) => r.data),
  updateMe: (payload) => api.patch("/users/me", payload).then((r) => r.data),
  getRecommendations: () => api.get("/users/me/recommendations").then((r) => r.data),
  changePassword: (payload) =>
    api.patch("/users/change-password", payload).then((r) => r.data),

  // Admin Overview & Users
  getAdminOverview: () => api.get("/admin/overview").then((r) => r.data),
  listAdminUsers: (params = {}) => api.get("/admin/users", { params }).then((r) => r.data),
  updateUserRole: (id, role) =>
    api.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data),
};
