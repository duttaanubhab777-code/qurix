import api from "./api.js";

export const passageApi = {
  list: (params = {}) => api.get("/passages", { params }).then((r) => r.data),
  getById: (id) => api.get(`/passages/${id}`).then((r) => r.data),
  create: (payload) => api.post("/passages", payload).then((r) => r.data),
  update: (id, payload) => api.patch(`/passages/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/passages/${id}`).then((r) => r.data),
};
