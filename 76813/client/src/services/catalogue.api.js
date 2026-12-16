import api from "./api.js";

export const catalogueApi = {
  listExams: (params = {}) => api.get("/exams", { params }).then((r) => r.data),
  listSubjects: (params = {}) => api.get("/subjects", { params }).then((r) => r.data),
  listChapters: (params = {}) => api.get("/chapters", { params }).then((r) => r.data),
  createExam: (payload) => api.post("/exams", payload).then((r) => r.data),
  createSubject: (payload) => api.post("/subjects", payload).then((r) => r.data),
  deleteSubject: (id) => api.delete(`/subjects/${id}`).then((r) => r.data),
  createChapter: (payload) => api.post("/chapters", payload).then((r) => r.data),
  deleteChapter: (id) => api.delete(`/chapters/${id}`).then((r) => r.data),
  mergeChapter: (sourceId, targetChapterId) => api.post(`/chapters/${sourceId}/merge`, { targetChapterId }).then((r) => r.data),
  addChapterTopic: (chapterId, payload) =>
    api.post(`/chapters/${chapterId}/topics`, payload).then((r) => r.data),
  removeChapterTopic: (chapterId, topicSlug) =>
    api.delete(`/chapters/${chapterId}/topics/${encodeURIComponent(topicSlug)}`).then((r) => r.data),
  seedOfficialSyllabus: () =>
    api.post("/admin/seed-syllabus").then((r) => r.data),
};
