import api from "./api.js";

export const catalogueApi = {
  listExams: (params = {}) => api.get("/exams", { params }).then((r) => r.data),
  listSubjects: (params = {}) => api.get("/subjects", { params }).then((r) => r.data),
  listChapters: (params = {}) => api.get("/chapters", { params }).then((r) => r.data),
  createExam: (payload) => api.post("/exams", payload).then((r) => r.data),
  createSubject: (payload) => api.post("/subjects", payload).then((r) => r.data),
  createChapter: (payload) => api.post("/chapters", payload).then((r) => r.data),
};
