import api from "./api.js";

export const adminApi = {
  getOverview: () => api.get("/admin/overview").then((r) => r.data),
  listUsers: (params = {}) => api.get("/admin/users", { params }).then((r) => r.data),
  updateUserRole: (id, role) =>
    api.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data),
  updateUserStatus: (id, status) =>
    api.patch(`/admin/users/${id}/status`, { status }).then((r) => r.data),
  seedOfficialSyllabus: () => api.post("/admin/seed-syllabus").then((r) => r.data),
};
