import api from "./api.js";

export const curriculumApi = {
  // Student-safe published catalog
  getStudentCatalog: () => api.get("/curriculum/catalog").then((r) => r.data),

  // Boards
  listBoards: (params = {}) => api.get("/curriculum/boards", { params }).then((r) => r.data),
  createBoard: (payload) => api.post("/curriculum/boards", payload).then((r) => r.data),
  updateBoard: (id, payload) => api.patch(`/curriculum/boards/${id}`, payload).then((r) => r.data),

  // Classes (6-12+)
  listClasses: (params = {}) => api.get("/curriculum/classes", { params }).then((r) => r.data),
  createClass: (payload) => api.post("/curriculum/classes", payload).then((r) => r.data),
  updateClass: (id, payload) => api.patch(`/curriculum/classes/${id}`, payload).then((r) => r.data),

  // Academic Sessions
  listSessions: (params = {}) => api.get("/curriculum/sessions", { params }).then((r) => r.data),
  createSession: (payload) => api.post("/curriculum/sessions", payload).then((r) => r.data),
  updateSession: (id, payload) => api.patch(`/curriculum/sessions/${id}`, payload).then((r) => r.data),

  // Curriculum Versions
  listVersions: (params = {}) => api.get("/curriculum/versions", { params }).then((r) => r.data),
  getVersionDetail: (id) => api.get(`/curriculum/versions/${id}`).then((r) => r.data),
  createVersion: (payload) => api.post("/curriculum/versions", payload).then((r) => r.data),
  updateVersion: (id, payload) => api.patch(`/curriculum/versions/${id}`, payload).then((r) => r.data),
  transitionVersionStatus: (id, payload) =>
    api.post(`/curriculum/versions/${id}/status`, payload).then((r) => r.data),
  compareVersions: (baseVersionId, targetVersionId) =>
    api
      .get("/curriculum/versions/compare", { params: { baseVersionId, targetVersionId } })
      .then((r) => r.data),

  // Curriculum Subjects & Chapters
  listVersionSubjects: (versionId) =>
    api.get(`/curriculum/versions/${versionId}/subjects`).then((r) => r.data),
  createVersionSubject: (versionId, payload) =>
    api.post(`/curriculum/versions/${versionId}/subjects`, payload).then((r) => r.data),
  listVersionChapters: (versionId, params = {}) =>
    api.get(`/curriculum/versions/${versionId}/chapters`, { params }).then((r) => r.data),
  createVersionChapter: (versionId, payload) =>
    api.post(`/curriculum/versions/${versionId}/chapters`, payload).then((r) => r.data),
  updateChapter: (chapterId, payload) =>
    api.patch(`/curriculum/chapters/${chapterId}`, payload).then((r) => r.data),

  // Question <-> Curriculum Mappings
  listQuestionMappings: (params = {}) =>
    api.get("/curriculum/mappings/questions", { params }).then((r) => r.data),
  mapQuestion: (payload) =>
    api.post("/curriculum/mappings/questions", payload).then((r) => r.data),
  bulkMapQuestions: (payload) =>
    api.post("/curriculum/mappings/questions/bulk", payload).then((r) => r.data),
  updateQuestionMapping: (mappingId, payload) =>
    api.patch(`/curriculum/mappings/questions/${mappingId}`, payload).then((r) => r.data),
  unmapQuestion: (mappingId, reason = "") =>
    api
      .delete(`/curriculum/mappings/questions/${mappingId}`, { params: reason ? { reason } : {} })
      .then((r) => r.data),
  restoreQuestionMapping: (mappingId) =>
    api.post(`/curriculum/mappings/questions/${mappingId}/restore`).then((r) => r.data),

  // Question <-> Exam Mappings
  listExamMappings: (params = {}) =>
    api.get("/curriculum/mappings/exams", { params }).then((r) => r.data),
  mapQuestionToExam: (payload) =>
    api.post("/curriculum/mappings/exams", payload).then((r) => r.data),
  updateExamMapping: (mappingId, payload) =>
    api.patch(`/curriculum/mappings/exams/${mappingId}`, payload).then((r) => r.data),
  unmapQuestionFromExam: (mappingId, reason = "") =>
    api
      .delete(`/curriculum/mappings/exams/${mappingId}`, { params: reason ? { reason } : {} })
      .then((r) => r.data),
  restoreExamMapping: (mappingId) =>
    api.post(`/curriculum/mappings/exams/${mappingId}/restore`).then((r) => r.data),
};
