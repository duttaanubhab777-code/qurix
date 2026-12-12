import api from "./api.js";

const dataUrlToBlob = async (dataUrl) => {
  const res = await fetch(dataUrl);
  return res.blob();
};

export const uploadApi = {
  uploadAnswerSheetFromDataUrl: async (dataUrl) => {
    const blob = await dataUrlToBlob(dataUrl);
    const form = new FormData();
    form.append("file", blob, `answer-sheet-${Date.now()}.jpg`);
    return api
      .post("/uploads/answer-sheet", form, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },

  uploadQuestionAsset: (file, replacePublicId = "") => {
    const form = new FormData();
    form.append("file", file);
    if (replacePublicId) form.append("replacePublicId", replacePublicId);
    return api
      .post("/uploads/question-asset", form, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },

  deleteAsset: (publicId) =>
    api.delete("/uploads/asset", { data: { publicId } }).then((r) => r.data),

  parseOcrDocument: (file, { lang = "eng" } = {}) => {
    const form = new FormData();
    form.append("file", file);
    if (lang) form.append("lang", lang);
    return api
      .post("/uploads/ocr-parse", form, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data);
  },

  parsePastedText: (text) =>
    api.post("/uploads/parse-text", { text }).then((r) => r.data),

  cleanupExpiredSheets: () =>
    api.post("/uploads/cleanup-expired").then((r) => r.data),
};
