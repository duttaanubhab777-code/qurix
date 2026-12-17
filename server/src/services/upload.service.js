import crypto from "node:crypto";
import { cloudinary, isCloudinaryConfigured } from "../config/cloudinary.js";
import { env } from "../config/env.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import { Question } from "../models/question.model.js";
import { Passage } from "../models/passage.model.js";
import { Test } from "../models/test.model.js";
import { UploadAsset } from "../models/upload.model.js";
import { OcrJob } from "../models/ocr-job.model.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  cleanRawText,
  parseCandidateQuestionsFromText,
  parseSingleQuestionText,
} from "../utils/question-parser.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const ALLOWED_OCR_LANGS = new Set(["eng", "ben", "eng+ben"]);
const MAX_SHEETS_PER_QUESTION = 5;
const MAX_SHEETS_PER_ATTEMPT = 25;
const OCR_JOB_TTL_MS = 30 * 60 * 1000;
const MAX_OCR_QUEUE_LENGTH = 20;
// Render free = 512 MB RAM. Every queued OCR job keeps its whole file in RAM,
// so the queue is limited by total BYTES as well as by job count.
const MAX_QUEUED_OCR_BYTES = 40 * 1024 * 1024;
// A phone photo above this decodes to a huge bitmap inside Tesseract (WASM) and spikes RAM.
const OCR_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
let queuedOcrBytes = 0;

let lastOpportunisticCleanup = 0;

const QUESTION_ASSET_PREFIX = "qurix/question-assets/";
const ANSWER_SHEET_PREFIX = "qurix/answer-sheets/";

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

  const [inQuestion, inPassage, inTestSnapshot] = await Promise.all([
    Question.exists({
      $or: [
        { "content.assets.publicId": id },
        { "options.content.assets.publicId": id },
        { "solution.content.assets.publicId": id },
      ],
    }),
    Passage.exists({ "content.assets.publicId": id }),
    Test.exists({
      $or: [
        { "questionSnapshots.contentSnapshot.assets.publicId": id },
        { "questionSnapshots.optionsSnapshot.content.assets.publicId": id },
        { "questionSnapshots.solutionSnapshot.content.assets.publicId": id },
        { "passageSnapshots.contentSnapshot.assets.publicId": id },
      ],
    }),
  ]);

  if (inQuestion || inPassage || inTestSnapshot) {
    throw ApiError.conflict(
      "Cannot delete asset while it is still referenced by a question, passage, or test snapshot"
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

/**
 * C6: Enforces per-question (5) and per-attempt (25) limits on answer-sheet uploads
 * when attemptId / questionId are supplied.
 */
export const assertAnswerSheetQuota = async ({ attemptId, questionId, userId }) => {
  if (!attemptId) {
    throw ApiError.badRequest("attemptId is required for answer sheet uploads");
  }
  const attempt = await TestAttempt.findById(attemptId)
    .select("userId state responses.questionId responses.answerSheetUrls")
    .lean();

  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.userId.toString() !== String(userId)) {
    throw ApiError.forbidden("You cannot upload answer sheets for another user's attempt");
  }

  const totalSheets = (attempt.responses || []).reduce(
    (sum, r) => sum + (r.answerSheetUrls?.length || 0),
    0
  );
  if (totalSheets >= MAX_SHEETS_PER_ATTEMPT) {
    throw ApiError.badRequest(
      `Maximum ${MAX_SHEETS_PER_ATTEMPT} answer sheet photos allowed per attempt`
    );
  }

  if (questionId) {
    const resp = (attempt.responses || []).find(
      (r) => r.questionId.toString() === String(questionId)
    );
    if ((resp?.answerSheetUrls?.length || 0) >= MAX_SHEETS_PER_QUESTION) {
      throw ApiError.badRequest(
        `Maximum ${MAX_SHEETS_PER_QUESTION} answer sheet photos allowed per question`
      );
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

export const uploadBufferToCloudinary = async ({
  buffer,
  folder = "qurix/misc",
  tags = [],
  replacePublicId = "",
  uploadedBy = null,
  attemptId = null,
  questionId = null,
  extractOcrText = false,
  ocrLang = "eng",
  transformation = [{ quality: "auto:good", fetch_format: "auto" }],
}) => {
  if (!isCloudinaryConfigured()) {
    throw ApiError.badRequest(
      "Cloudinary is not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in server/.env."
    );
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  const uploaded = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        tags,
        transformation,
        phash: true,
      },
      (err, result) => {
        if (err) return reject(err);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });

  const ocrText =
    extractOcrText && folder === "qurix/question-assets"
      ? await extractImageOcrTextSafe(buffer, { lang: ocrLang })
      : "";

  if (
    (folder === "qurix/question-assets" || folder === "qurix/answer-sheets") &&
    uploadedBy
  ) {
    await UploadAsset.create({
      uploadedBy,
      attemptId: folder === "qurix/answer-sheets" ? attemptId || null : null,
      questionId: folder === "qurix/answer-sheets" ? questionId || null : null,
      publicId: uploaded.public_id,
      secureUrl: uploaded.secure_url,
      resourceType: "IMAGE",
      format: uploaded.format || "",
      bytes: uploaded.bytes || 0,
      sha256,
      phash: uploaded.phash ? String(uploaded.phash).trim().toLowerCase() : null,
      extractedText: ocrText,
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
    sha256,
    phash: uploaded.phash ? String(uploaded.phash).trim().toLowerCase() : null,
    ...(ocrText ? { ocrText } : {}),
  };
};

export const cleanupExpiredAnswerSheets = async (auditCtx = null) => {
  const cutoff = new Date(Date.now() - SEVEN_DAYS_MS);
  const pendingAttemptIds = await Result.distinct("attemptId", {
    pendingManualCount: { $gt: 0 },
  });

  const expiredAttempts = await TestAttempt.find({
    createdAt: { $lt: cutoff },
    "responses.answerSheetUrls.0": { $exists: true },
    ...(pendingAttemptIds.length > 0 ? { _id: { $nin: pendingAttemptIds } } : {}),
  }).limit(100);

  let cleanedAttempts = 0;
  let destroyedAssets = 0;

  for (const attempt of expiredAttempts) {
    let changed = false;
    for (const resp of attempt.responses) {
      if (resp.answerSheetUrls?.length > 0) {
        for (const url of resp.answerSheetUrls) {
          const match = String(url).match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-z0-9]+$/i);
          const publicId = match?.[1] ? String(match[1]).trim() : "";
          if (publicId && publicId.startsWith(ANSWER_SHEET_PREFIX) && !publicId.includes("..")) {
            const res = await destroyCloudinaryAsset(publicId);
            if (res.destroyed) {
              destroyedAssets += 1;
              await UploadAsset.deleteOne({ publicId }).catch(() => {});
            }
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

export { parseCandidateQuestionsFromText };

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

/* ------------------------------------------------------------------ */
/* B6: Bounded in-process OCR Queue + Reusable Tesseract Worker + Jobs */
/* ------------------------------------------------------------------ */

const ocrTaskQueue = [];
let activeOcrWorkers = 0;

export const getRssMb = () => Math.round(process.memoryUsage().rss / (1024 * 1024));

// Only enforced in production (tests / local dev use far more RAM than a 512 MB host).
export const isUnderMemoryPressure = () =>
  env.isProd && getRssMb() >= env.OCR_MEMORY_LIMIT_MB;

const isPdfUpload = (file = {}) =>
  file.mimetype === "application/pdf" ||
  file.mimetype === "application/x-pdf" ||
  /\.pdf$/i.test(file.originalname || "") ||
  (Buffer.isBuffer(file.buffer) && file.buffer.subarray(0, 5).toString("ascii") === "%PDF-");

/**
 * Rejects OCR work BEFORE it allocates more memory (image too big, server near its RAM limit).
 */
const assertOcrCapacity = (file, { reserveBytes = 0 } = {}) => {
  const size = file?.buffer?.length || 0;
  if (!isPdfUpload(file) && size > OCR_IMAGE_MAX_BYTES) {
    throw ApiError.badRequest(
      "This image is too large for OCR (max 8 MB). Please crop/compress it or split it into smaller pages."
    );
  }
  if (isUnderMemoryPressure()) {
    releaseIdleOcrMemory().catch(() => {});
    throw ApiError.tooManyRequests(
      "Server memory is busy right now. Please retry in a minute."
    );
  }
  if (reserveBytes && queuedOcrBytes + reserveBytes > MAX_QUEUED_OCR_BYTES) {
    throw ApiError.tooManyRequests("OCR queue is currently full. Please retry shortly.");
  }
};

const getMaxOcrConcurrency = () =>
  Math.max(1, Math.min(4, Number(env.OCR_CONCURRENCY || 1)));

const runInOcrQueue = (fn) =>
  new Promise((resolve, reject) => {
    if (ocrTaskQueue.length >= MAX_OCR_QUEUE_LENGTH) {
      return reject(
        ApiError.tooManyRequests("OCR queue is currently full. Please retry shortly.")
      );
    }
    ocrTaskQueue.push({ fn, resolve, reject });
    drainOcrQueue();
  });

const drainOcrQueue = () => {
  const limit = getMaxOcrConcurrency();
  while (activeOcrWorkers < limit && ocrTaskQueue.length > 0) {
    const task = ocrTaskQueue.shift();
    activeOcrWorkers += 1;
    Promise.resolve()
      .then(() => task.fn())
      .then(task.resolve, task.reject)
      .finally(() => {
        activeOcrWorkers -= 1;
        drainOcrQueue();
      });
  }
};

// Reusable Tesseract worker per language with idle termination to free RAM on 512 MB Render
export const TESSERACT_IDLE_TTL_MS = 20 * 1000;
const tesseractWorkers = new Map();
const tesseractWorkerTimers = new Map();
const tesseractWorkerActive = new Map();

const clearWorkerIdleTimer = (lang) => {
  const timer = tesseractWorkerTimers.get(lang);
  if (timer) {
    clearTimeout(timer);
    tesseractWorkerTimers.delete(lang);
  }
};

const scheduleWorkerIdleCleanup = (lang) => {
  clearWorkerIdleTimer(lang);
  const timer = setTimeout(async () => {
    tesseractWorkerTimers.delete(lang);
    if ((tesseractWorkerActive.get(lang) || 0) > 0) return;
    const workerPromise = tesseractWorkers.get(lang);
    if (!workerPromise) return;
    tesseractWorkers.delete(lang);
    try {
      const worker = await workerPromise;
      await worker?.terminate?.();
    } catch {
      // Ignore cleanup errors on already-closed workers
    }
  }, TESSERACT_IDLE_TTL_MS);
  timer.unref?.();
  tesseractWorkerTimers.set(lang, timer);
};

// Keep at most ONE Tesseract worker alive (each loaded language model costs 100-400 MB).
const terminateIdleWorkersExcept = async (keepLang = null) => {
  for (const [lang, workerPromise] of [...tesseractWorkers.entries()]) {
    if (lang === keepLang) continue;
    if ((tesseractWorkerActive.get(lang) || 0) > 0) continue;
    clearWorkerIdleTimer(lang);
    tesseractWorkers.delete(lang);
    try {
      const worker = await workerPromise;
      await worker?.terminate?.();
    } catch {
      // Ignore cleanup errors on already-closed workers
    }
  }
};

// Frees every Tesseract worker that is not currently recognising something.
export const releaseIdleOcrMemory = () => terminateIdleWorkersExcept(null);

export const terminateAllTesseractWorkers = async () => {
  for (const lang of [...tesseractWorkerTimers.keys()]) {
    clearWorkerIdleTimer(lang);
  }
  const entries = [...tesseractWorkers.entries()];
  tesseractWorkers.clear();
  tesseractWorkerActive.clear();
  await Promise.allSettled(
    entries.map(async ([, workerPromise]) => {
      const worker = await workerPromise;
      await worker?.terminate?.();
    })
  );
};

export const extractImageOcrTextSafe = async (buffer, { lang = "eng" } = {}) => {
  if (!buffer || !Buffer.isBuffer(buffer) || buffer.length < 32) return "";
  // Best-effort OCR (used only for duplicate detection): never risk the server for it.
  if (buffer.length > OCR_IMAGE_MAX_BYTES || isUnderMemoryPressure()) return "";
  const ocrLang = ALLOWED_OCR_LANGS.has(String(lang).trim()) ? String(lang).trim() : "eng";
  try {
    const raw = await runInOcrQueue(() => recognizeWithReusableWorker(buffer, ocrLang));
    return String(raw || "").replace(/\s+/g, " ").trim().slice(0, 4000);
  } catch {
    return "";
  }
};

const recognizeWithReusableWorker = async (buffer, lang) => {
  const Tesseract = await import("tesseract.js");
  if (typeof Tesseract.createWorker === "function") {
    clearWorkerIdleTimer(lang);
    tesseractWorkerActive.set(lang, (tesseractWorkerActive.get(lang) || 0) + 1);
    try {
      let workerPromise = tesseractWorkers.get(lang);
      if (!workerPromise) {
        await terminateIdleWorkersExcept(lang);
        workerPromise = Tesseract.createWorker(lang).catch((err) => {
          tesseractWorkers.delete(lang);
          throw err;
        });
        tesseractWorkers.set(lang, workerPromise);
      }
      const worker = await workerPromise;
      const result = await worker.recognize(buffer);
      return result?.data?.text || "";
    } finally {
      const remaining = Math.max(0, (tesseractWorkerActive.get(lang) || 1) - 1);
      if (remaining === 0) {
        tesseractWorkerActive.delete(lang);
        scheduleWorkerIdleCleanup(lang);
      } else {
        tesseractWorkerActive.set(lang, remaining);
      }
    }
  }
  const result = await Tesseract.recognize(buffer, lang);
  return result?.data?.text || "";
};

const extractPdfPageLines = (items = [], pageWidth = 612) => {
  const positioned = items
    .map((it) => ({
      str: it?.str ?? "",
      x: Array.isArray(it?.transform) ? it.transform[4] : 0,
      y: Array.isArray(it?.transform) ? it.transform[5] : 0,
    }))
    .filter((it) => it.str.length > 0);

  if (positioned.length === 0) return "";

  const midX = pageWidth / 2;
  const leftItems = positioned.filter((it) => it.x < midX - 15);
  const rightItems = positioned.filter((it) => it.x >= midX - 15);
  const isTwoColumn = leftItems.length >= 10 && rightItems.length >= 10;

  const buildLines = (colItems) => {
    const sorted = [...colItems].sort((a, b) => b.y - a.y || a.x - b.x);
    const lineGroups = [];
    for (const it of sorted) {
      const last = lineGroups[lineGroups.length - 1];
      if (last && Math.abs(last.y - it.y) <= 6) {
        last.items.push(it);
      } else {
        lineGroups.push({ y: it.y, items: [it] });
      }
    }
    return lineGroups
      .map((g) => {
        g.items.sort((a, b) => a.x - b.x);
        let line = "";
        for (const it of g.items) {
          const s = it.str;
          line += line && s && !line.endsWith(" ") && !s.startsWith(" ") ? ` ${s}` : s;
        }
        return line.replace(/[ \t]+/g, " ").trim();
      })
      .filter(Boolean);
  };

  if (!isTwoColumn) {
    return buildLines(positioned).join("\n");
  }
  return [...buildLines(leftItems), ...buildLines(rightItems)].join("\n");
};

const extractFileCore = async (file, { lang = "eng", onProgress = null } = {}) => {
  if (!file?.buffer) {
    throw ApiError.badRequest("No file uploaded");
  }

  const ocrLang = ALLOWED_OCR_LANGS.has(String(lang).trim())
    ? String(lang).trim()
    : "eng";
  let extractedText = "";
  const PDF_MAX_PAGES = 25;
  let scannedPdfDetected = false;
  let totalPages = 1;
  let pagesProcessed = 1;
  let pagesTruncated = false;
  const warnings = [];

  const isPdfFile =
    file.mimetype === "application/pdf" ||
    file.mimetype === "application/x-pdf" ||
    /\.pdf$/i.test(file.originalname || "") ||
    (Buffer.isBuffer(file.buffer) && file.buffer.subarray(0, 5).toString("ascii") === "%PDF-");

  if (isPdfFile) {
    onProgress?.(15);
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    let pdfDoc;
    try {
      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(file.buffer),
        verbosity: 0,
        disableFontFace: true,
        useSystemFonts: true,
      });
      pdfDoc = await loadingTask.promise;
    } catch (pdfErr) {
      const msg = String(pdfErr?.message || "");
      if (/password/i.test(msg)) {
        throw ApiError.badRequest("This PDF is password-protected. Please unlock it first and re-upload.");
      }
      throw ApiError.badRequest(
        "Could not read this PDF file. Please verify it is a valid PDF or upload page images (PNG/JPG)."
      );
    }
    totalPages = pdfDoc.numPages;
    const maxPages = Math.min(pdfDoc.numPages, PDF_MAX_PAGES);
    pagesProcessed = maxPages;
    if (totalPages > PDF_MAX_PAGES) {
      pagesTruncated = true;
      warnings.push(
        `This PDF has ${totalPages} pages, but only the first ${PDF_MAX_PAGES} pages were processed. Split the remaining ${totalPages - PDF_MAX_PAGES} page(s) into a separate file to import them.`
      );
    }
    const pages = [];

    try {
      for (let p = 1; p <= maxPages; p += 1) {
        const page = await pdfDoc.getPage(p);
        const vp = typeof page.getViewport === "function" ? page.getViewport({ scale: 1 }) : null;
        const content = await page.getTextContent();
        pages.push(extractPdfPageLines(content.items, vp?.width || 612));
        // Release per-page parsed data right away instead of holding all pages until the end
        try {
          page.cleanup?.();
        } catch {
          // ignore
        }
        onProgress?.(15 + Math.round((p / maxPages) * 70));
      }
    } finally {
      // pdf.js keeps the whole document + fonts in RAM until destroy() is called
      try {
        await pdfDoc.destroy?.();
      } catch {
        // ignore
      }
    }
    extractedText = pages.join("\n\n");

    const cleanedPdfText = cleanRawText(extractedText);
    if (extractedText.trim().length < 30 || cleanedPdfText.length < 30) {
      scannedPdfDetected = true;
      warnings.push(
        "This PDF appears to be a scanned image without an embedded text layer. Please upload individual page images (PNG/JPG) for Tesseract OCR."
      );
    }
  } else if (file.mimetype === "text/plain") {
    onProgress?.(50);
    extractedText = file.buffer.toString("utf8");
  } else {
    onProgress?.(20);
    extractedText = await recognizeWithReusableWorker(file.buffer, ocrLang);
    onProgress?.(85);
  }

  const candidates = parseCandidateQuestionsFromText(extractedText);
  if (candidates.length === 0 && warnings.length === 0) {
    warnings.push(
      "Text was extracted, but no numbered questions or options were recognized. Try pasting a sample into Smart Paste or uploading clearer page images."
    );
  }
  onProgress?.(100);

  return {
    fileName: file.originalname,
    mimeType: file.mimetype,
    lang: ocrLang,
    totalPages,
    pagesProcessed,
    pagesTruncated,
    scannedPdfDetected,
    warnings,
    rawText: extractedText.trim(),
    candidateCount: candidates.length,
    candidates,
  };
};

/**
 * Synchronous OCR extraction routed through the bounded in-process OCR queue (B6).
 */
export const extractTextFromUploadedFile = async (file, { lang = "eng" } = {}) => {
  if (!file?.buffer) {
    throw ApiError.badRequest("No file uploaded");
  }
  assertOcrCapacity(file);
  return runInOcrQueue(() => extractFileCore(file, { lang }));
};

/**
 * B6: Asynchronous OCR Job API — enqueues file into bounded OCR queue and returns jobId immediately.
 */
export const enqueueOcrJob = async (file, { lang = "eng", userId = null } = {}) => {
  if (!file?.buffer) {
    throw ApiError.badRequest("No file uploaded");
  }

  const fileBytes = file.buffer.length;
  assertOcrCapacity(file, { reserveBytes: fileBytes });

  if (ocrTaskQueue.length >= MAX_OCR_QUEUE_LENGTH) {
    throw ApiError.tooManyRequests("OCR queue is currently full. Please retry shortly.");
  }

  const jobId = crypto.randomUUID();
  const safeLang = ALLOWED_OCR_LANGS.has(String(lang).trim()) ? String(lang).trim() : "eng";
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OCR_JOB_TTL_MS);

  // Reserve the bytes BEFORE any await so concurrent requests cannot overshoot the limit.
  queuedOcrBytes += fileBytes;

  let created;
  try {
    created = await OcrJob.create({
      jobId,
      userId: userId ? String(userId) : null,
      fileName: file.originalname,
      mimeType: file.mimetype,
      lang: safeLang,
      status: "QUEUED",
      progress: 0,
      result: null,
      error: null,
      completedAt: null,
      expiresAt,
    });
  } catch (err) {
    queuedOcrBytes = Math.max(0, queuedOcrBytes - fileBytes);
    throw err;
  }

  // Keep only what the job needs, and drop the buffer reference as soon as the job ends
  // so the (up to 15 MB) file can be garbage-collected instead of living in the closure.
  const payload = {
    originalname: file.originalname,
    mimetype: file.mimetype,
    buffer: file.buffer,
  };
  const releasePayload = () => {
    if (payload.buffer) {
      payload.buffer = null;
      queuedOcrBytes = Math.max(0, queuedOcrBytes - fileBytes);
    }
  };

  // Fire-and-forget execution inside the bounded queue
  runInOcrQueue(async () => {
    await OcrJob.updateOne({ jobId }, { $set: { status: "PROCESSING", progress: 5 } }).catch(() => {});
    let lastProgressWrite = 0;
    try {
      const result = await extractFileCore(payload, {
        lang: safeLang,
        onProgress: (pct) => {
          // Throttle DB writes: at most one progress update per 700 ms
          const t = Date.now();
          if (pct < 100 && t - lastProgressWrite < 700) return;
          lastProgressWrite = t;
          OcrJob.updateOne({ jobId }, { $set: { progress: pct } }).catch(() => {});
        },
      });
      await OcrJob.updateOne(
        { jobId },
        {
          $set: {
            result,
            status: "COMPLETED",
            progress: 100,
            completedAt: new Date(),
          },
        }
      ).catch(() => {});
    } catch (err) {
      await OcrJob.updateOne(
        { jobId },
        {
          $set: {
            status: "FAILED",
            error: err?.message || "OCR processing failed",
            completedAt: new Date(),
          },
        }
      ).catch(() => {});
    } finally {
      releasePayload();
    }
  }).catch((err) => {
    releasePayload();
    OcrJob.updateOne(
      { jobId },
      {
        $set: {
          status: "FAILED",
          error: err?.message || "OCR queue rejected job",
          completedAt: new Date(),
        },
      }
    ).catch(() => {});
  });

  return {
    jobId: created.jobId,
    status: created.status,
    progress: created.progress,
    fileName: created.fileName,
    createdAt: created.createdAt?.toISOString?.() || now.toISOString(),
  };
};

export const getOcrJobStatus = async (jobId, actor = null) => {
  const job = await OcrJob.findOne({
    jobId: String(jobId),
    expiresAt: { $gt: new Date() },
  }).lean();
  if (!job) {
    throw ApiError.notFound("OCR job not found or expired");
  }
  const actorRole = actor ? normalizeRole(actor.role) : ROLES.STUDENT;
  if (
    job.userId &&
    actor?.id &&
    job.userId !== String(actor.id) &&
    actorRole !== ROLES.ADMIN &&
    actorRole !== ROLES.SUPER_ADMIN
  ) {
    throw ApiError.forbidden("You do not have access to this OCR job");
  }

  return {
    jobId: job.jobId,
    status: job.status,
    progress: job.progress,
    fileName: job.fileName,
    mimeType: job.mimeType,
    lang: job.lang,
    result: job.result,
    error: job.error,
    createdAt: job.createdAt ? new Date(job.createdAt).toISOString() : null,
    completedAt: job.completedAt ? new Date(job.completedAt).toISOString() : null,
  };
};

export const getOcrQueueStats = () => ({
  active: activeOcrWorkers,
  queued: ocrTaskQueue.length,
  queuedMb: Math.round((queuedOcrBytes / (1024 * 1024)) * 10) / 10,
  rssMb: getRssMb(),
  concurrency: getMaxOcrConcurrency(),
});
