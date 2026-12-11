import api from "./api.js";

export const testApi = {
  listBlueprints: (params = {}) =>
    api.get("/blueprints", { params }).then((r) => r.data),
  createBlueprint: (payload) => api.post("/blueprints", payload).then((r) => r.data),
  generateAuto: (payload) =>
    api.post("/tests/generate", payload).then((r) => r.data),
  createManual: (payload) =>
    api.post("/tests/manual", payload).then((r) => r.data),
  listTests: (params = {}) => api.get("/tests", { params }).then((r) => r.data),
  getTestById: (id) => api.get(`/tests/${id}`).then((r) => r.data),

  startAttempt: (payload) => api.post("/attempts/start", payload).then((r) => r.data),
  saveResponse: (attemptId, payload) =>
    api.put(`/attempts/${attemptId}/responses`, payload).then((r) => r.data),
  recordProctoring: (attemptId, eventType) =>
    api
      .post(`/attempts/${attemptId}/proctoring`, { eventType })
      .then((r) => r.data),
  submitAttempt: (attemptId) =>
    api.post(`/attempts/${attemptId}/submit`).then((r) => r.data),
  listPendingGrading: (params = {}) =>
    api.get("/attempts/pending-grading", { params }).then((r) => r.data),
  gradeManual: (attemptId, grades) =>
    api.patch(`/attempts/${attemptId}/grade`, { grades }).then((r) => r.data),
};
