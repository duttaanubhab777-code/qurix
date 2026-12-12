import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Question } from "../models/question.model.js";
import { Passage } from "../models/passage.model.js";
import { UploadAsset } from "../models/upload.model.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  parseCandidateQuestionsFromText,
  parseSingleQuestionText,
} from "../utils/question-parser.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ALLOWED_OCR_LANGS = new Set(["eng", "ben", "eng+ben"]);
let lastOpportunisticCleanup = 0;

/**
 * Cloudinary Zero-Waste: পুরনো বা ডিলিট হওয়া অ্যাসেট সঙ্গে সঙ্গে ডিলিট করে
 */
const QUESTION_ASSET_PREFIX = "qurix/question-assets/";

/**
 * A5: Validates that a Cloudinary publicId is strictly under qurix/question-assets/,
 * not referenced by any Question or Passage, and owned by the caller if TEACHER.
 */
export const assertCanDeleteQuestionAsset = async (publicId, actor = null) => {
  const id = String(publicId || "").trim();
  if (!id || !id.startsWith(QUESTION_ASSET_PREFIX) || id.includes("..")) {
    throw ApiError.forbidden(
      "Asset deletion is restricted to files under qurix/question-assets/"
    );
  }

  const [inQuestion, inPassage] = await Promise.all([
    Question.exists({
      $or: [
        { "content.assets.publicId": id },
        { "options.content.assets.publicId": id },
        { "solution.content.assets.publicId": id },
      ],
    }),
    Passage.exists({ "content.assets.publicId": id }),
  ]);

  if (inQuestion || inPassage) {
    throw ApiError.conflict(
      "Cannot delete asset while it is still referenced by a question or passage"
    );
  }

  const actorRole = actor ? normalizeRole(actor.role) : ROLES.STUDENT;
  if (actorRole !== ROLES.ADMIN && actorRole !== ROLES.SUPER_ADMIN) {
    const owned = await UploadAsset.exists({
      publicId: id,
      uploadedBy: actor?.id,
    });
    if (!owned) {
      throw ApiError.forbidden("You can only delete question assets that you uploaded");
    }
  }
};

export const destroyCloudinaryAsset = async (publicId) => {
  if (!publicId || !isCloudinaryConfigured()) return { skipped: true };
  try {
    const res = await cloudinary.uploader.destroy(publicId, { invalidate: true });
    return { destroyed: res?.result === "ok", raw: res };
  } catch (err) {
    return { destroyed: false, error: err?.message };
  }
};

/**
 * বাফার থেকে সরাসরি Cloudinary-তে আপলোড (Zero-Waste replacePublicId সাপোর্টসহ)
 */
export const uploadBufferToCloudinary = async ({
  buffer,
  folder = "qurix/misc",
  tags = [],
  replacePublicId = "",
  uploadedBy = null,
}) => {
  if (!isCloudinaryConfigured()) {
    throw ApiError.badRequest(
      "Cloudinary is not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in server/.env."
    );
  }

  const uploaded = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        tags,
        transformation: [{ quality: "auto:good", fetch_format: "auto" }],
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });

  if (folder === "qurix/question-assets" && uploadedBy) {
    await UploadAsset.create({
      uploadedBy,
      publicId: uploaded.public_id,
      secureUrl: uploaded.secure_url,
      resourceType: "IMAGE",
      format: uploaded.format || "",
      bytes: uploaded.bytes || 0,
    }).catch(() => {});
  }

  if (replacePublicId && replacePublicId !== uploaded.public_id) {
    await destroyCloudinaryAsset(replacePublicId);
    await UploadAsset.deleteOne({ publicId: replacePublicId }).catch(() => {});
  }

  return {
    url: uploaded.secure_url,
    secureUrl: uploaded.secure_url,
    publicId: uploaded.public_id,
    width: uploaded.width,
    height: uploaded.height,
    bytes: uploaded.bytes,
    format: uploaded.format,
  };
};

/**
 * ৭ দিনের পুরনো উত্তরপত্র (Answer Sheet) অটো-ক্লিনআপ — Render ফ্রি টিয়ারে কোনো ক্রনজব ছাড়াই কাজ করবে
 */
export const cleanupExpiredAnswerSheets = async (auditCtx = null) => {
  const cutoff = new Date(Date.now() - SEVEN_DAYS_MS);
  const expiredAttempts = await TestAttempt.find({
    createdAt: { $lt: cutoff },
    "responses.answerSheetUrls.0": { $exists: true },
  }).limit(100);

  let cleanedAttempts = 0;
  let destroyedAssets = 0;

  for (const attempt of expiredAttempts) {
    let changed = false;
    for (const resp of attempt.responses) {
      if (resp.answerSheetUrls?.length > 0) {
        for (const url of resp.answerSheetUrls) {
          const match = String(url).match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-z0-9]+$/i);
          if (match?.[1]) {
            const res = await destroyCloudinaryAsset(match[1]);
            if (res.destroyed) destroyedAssets += 1;
          }
        }
        resp.answerSheetUrls = [];
        changed = true;
      }
    }
    if (changed) {
      await attempt.save();
      cleanedAttempts += 1;
    }
  }

  if (auditCtx && cleanedAttempts > 0) {
    await recordAuditLog({
      ...auditCtx,
      action: "EXPIRED_ANSWER_SHEETS_CLEANED",
      resourceType: "TestAttempt",
      metadata: { cleanedAttempts, destroyedAssets, cutoff: cutoff.toISOString() },
    });
  }

  return { cleanedAttempts, destroyedAssets, cutoff: cutoff.toISOString() };
};

export const maybeTriggerOpportunisticCleanup = () => {
  const now = Date.now();
  if (now - lastOpportunisticCleanup < 12 * 60 * 60 * 1000) return;
  lastOpportunisticCleanup = now;
  cleanupExpiredAnswerSheets().catch(() => {});
};

/**
 * Re-export smart parser so existing imports/tests keep working seamlessly.
 */
export { parseCandidateQuestionsFromText };

/**
 * Smart Paste: পেস্ট করা টেক্সট থেকে একটি বা একাধিক প্রশ্ন পার্স করে।
 */
export const parsePastedQuestionText = (rawText = "") => {
  const text = String(rawText || "").trim();
  if (!text) {
    throw ApiError.badRequest("Please paste question text to analyse");
  }
  if (text.length > 100_000) {
    throw ApiError.badRequest("Pasted text is too large (max 100,000 characters)");
  }

  const multi = parseCandidateQuestionsFromText(text, { maxQuestions: 200 });
  if (multi.length > 1) {
    return {
      mode: "MULTIPLE",
      candidateCount: multi.length,
      candidates: multi,
    };
  }

  const single = parseSingleQuestionText(text);
  const candidates = single ? [single] : [];
  return {
    mode: "SINGLE",
    candidateCount: candidates.length,
    candidates,
  };
};

/**
 * PDF text items থেকে লাইন-ব্রেক ঠিক রেখে টেক্সট বের করে (যাতে প্রশ্ন ও অপশন আলাদা লাইনে থাকে)।
 */
const extractPdfPageLines = (items = []) => {
  const lines = [];
  let currentLine = "";
  let lastY = null;

  for (const item of items) {
    const str = item?.str ?? "";
    const y = Array.isArray(item?.transform) ? Math.round(item.transform[5]) : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = str;
    } else {
      currentLine += currentLine && str && !currentLine.endsWith(" ") && !str.startsWith(" ")
        ? ` ${str}`
        : str;
    }

    if (item?.hasEOL) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = "";
      lastY = null;
    } else if (y !== null) {
      lastY = y;
    }
  }

  if (currentLine.trim()) lines.push(currentLine.trim());
  return lines.join("\n");
};

/**
 * Bulk PDF / Image OCR এক্সট্র্যাকশন (pdfjs-dist + tesseract.js)
 */
export const extractTextFromUploadedFile = async (file, { lang = "eng" } = {}) => {
  if (!file?.buffer) {
    throw ApiError.badRequest("No file uploaded");
  }

  const ocrLang = ALLOWED_OCR_LANGS.has(String(lang).trim()) ? String(lang).trim() : "eng";
  let extractedText = "";

  if (file.mimetype === "application/pdf") {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(file.buffer) });
    const pdfDoc = await loadingTask.promise;
    const maxPages = Math.min(pdfDoc.numPages, 25);
    const pages = [];

    for (let p = 1; p <= maxPages; p += 1) {
      const page = await pdfDoc.getPage(p);
      const content = await page.getTextContent();
      pages.push(extractPdfPageLines(content.items));
    }
    extractedText = pages.join("\n\n");
  } else {
    const Tesseract = await import("tesseract.js");
    const result = await Tesseract.recognize(file.buffer, ocrLang);
    extractedText = result?.data?.text || "";
  }

  const candidates = parseCandidateQuestionsFromText(extractedText);

  return {
    fileName: file.originalname,
    mimeType: file.mimetype,
    lang: ocrLang,
    rawText: extractedText.trim(),
    candidateCount: candidates.length,
    candidates,
  };
};
