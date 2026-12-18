import api from "./api.js";

export const funArenaApi = {
  list: (params = {}) => api.get("/fun-arenas", { params }).then((r) => r.data),
  getBySlug: (slug) =>
    api.get(`/fun-arenas/${encodeURIComponent(slug)}`).then((r) => r.data),
  create: (payload) => api.post("/fun-arenas", payload).then((r) => r.data),
  update: (id, payload) =>
    api.patch(`/fun-arenas/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/fun-arenas/${id}`).then((r) => r.data),
  addSpotlight: (arenaId, payload) =>
    api.post(`/fun-arenas/${arenaId}/spotlights`, payload).then((r) => r.data),
  updateSpotlight: (arenaId, slug, payload) =>
    api
      .patch(`/fun-arenas/${arenaId}/spotlights/${encodeURIComponent(slug)}`, payload)
      .then((r) => r.data),
  removeSpotlight: (arenaId, slug) =>
    api
      .delete(`/fun-arenas/${arenaId}/spotlights/${encodeURIComponent(slug)}`)
      .then((r) => r.data),
};
