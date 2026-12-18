import api from "./api.js";

export const questionApi = {
  list: (params = {}) => api.get("/questions", { params }).then((r) => r.data),
  getById: (id, params = {}) =>
    api.get(`/questions/${id}`, { params }).then((r) => r.data),
  create: (payload) => api.post("/questions", payload).then((r) => r.data),
  bulkCreate: (payload) => api.post("/questions/bulk", payload).then((r) => r.data),
  update: (id, payload) => api.patch(`/questions/${id}`, payload).then((r) => r.data),
  review: (id, payload) =>
    api.patch(`/questions/${id}/review`, payload).then((r) => r.data),
  bulkAssignSpotlight: (payload) =>
    api.post("/questions/bulk-assign-spotlight", payload).then((r) => r.data),
  checkDuplicate: (payload) =>
    api.post("/questions/check-duplicate", payload).then((r) => r.data),
  bulkCheckDuplicates: (payload) =>
    api.post("/questions/bulk-check-duplicates", payload).then((r) => r.data),
  remove: (id) => api.delete(`/questions/${id}`).then((r) => r.data),
  listPassages: (params = {}) => api.get("/passages", { params }).then((r) => r.data),
  createPassage: (payload) => api.post("/passages", payload).then((r) => r.data),
};
