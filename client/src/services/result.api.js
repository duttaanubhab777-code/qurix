import api from "./api.js";

export const resultApi = {
  listMine: (params = {}) => api.get("/results", { params }).then((r) => r.data),
  getById: (id) => api.get(`/results/${id}`).then((r) => r.data),
  getLeaderboard: (params = {}) =>
    api.get("/analytics/leaderboards", { params }).then((r) => r.data),
  getOverview: () => api.get("/analytics/overview").then((r) => r.data),
};
