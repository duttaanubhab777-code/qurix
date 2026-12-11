import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { TestAttempt } from "../models/attempt.model.js";
import { ApiError } from "../utils/ApiError.js";
import { recordAuditLog } from "../utils/audit.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
let lastOpportunisticCleanup = 0;

/**
 * Cloudinary Zero-Waste: পুরনো বা ডিলিট হওয়া অ্যাসেট সঙ্গে সঙ্গে ডিলিট করে
 */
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

  // Zero-Waste: পুরনো অ্যাসেট থাকলে তাৎক্ষণিক ডিলিট
  if (replacePublicId && replacePublicId !== uploaded.public_id) {
    await destroyCloudinaryAsset(replacePublicId);
  }

  return {
    url: uploaded.secure_url,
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
 * OCR / PDF টেক্সট থেকে প্রশ্ন ও অপশন (A-D) আলাদা করার পার্সার
 */
export const parseCandidateQuestionsFromText = (rawText = "") => {
  const normalized = String(rawText)
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) return [];

  const blocks = normalized
    .split(/(?=(?:^|\n)\s*(?:Q\.?\s*\d+|\d+[\.\)])\s+)/i)
    .map((b) => b.trim())
    .filter((b) => b.length > 10);

  return blocks.slice(0, 50).map((block, idx) => {
    const cleaned = block.replace(/^(?:Q\.?\s*\d+|\d+[\.\)])\s+/i, "").trim();
    const optMatches = [
      ...cleaned.matchAll(/(?:^|\n|\s)\(?([A-D])[\)\.]\s+([^\n]+)/g),
    ];

    let stem = cleaned;
    const options = [];
    if (optMatches.length >= 2) {
      const firstOptIdx = optMatches[0].index ?? cleaned.length;
      stem = cleaned.slice(0, firstOptIdx).trim();
      for (const m of optMatches.slice(0, 4)) {
        options.push({ key: m[1].toUpperCase(), text: m[2].trim() });
      }
    }

    return {
      index: idx + 1,
      type: options.length >= 2 ? "SINGLE_CORRECT" : "SHORT_ANSWER",
      stem,
      options,
    };
  });
};

/**
 * Bulk PDF / Image OCR এক্সট্র্যাকশন (pdfjs-dist + tesseract.js)
 */
export const extractTextFromUploadedFile = async (file) => {
  if (!file?.buffer) {
    throw ApiError.badRequest("No file uploaded");
  }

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
      const line = content.items.map((item) => item.str || "").join(" ");
      pages.push(line);
    }
    extractedText = pages.join("\n\n");
  } else {
    const Tesseract = await import("tesseract.js");
    const result = await Tesseract.recognize(file.buffer, "eng");
    extractedText = result?.data?.text || "";
  }

  const candidates = parseCandidateQuestionsFromText(extractedText);

  return {
    fileName: file.originalname,
    mimeType: file.mimetype,
    rawText: extractedText.trim(),
    candidateCount: candidates.length,
    candidates,
  };
};
