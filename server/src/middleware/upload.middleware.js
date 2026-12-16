import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

const IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const OCR_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/x-pdf",
]);
const OCR_EXT_RE = /\.(pdf|jpe?g|png|webp)$/i;

export const isAcceptedOcrFile = (file = {}) => {
  const mime = String(file.mimetype || "").toLowerCase().trim();
  if (OCR_MIMES.has(mime)) return true;
  if (!mime || mime === "application/octet-stream" || mime === "binary/octet-stream") {
    return OCR_EXT_RE.test(String(file.originalname || ""));
  }
  return false;
};

const storage = multer.memoryStorage();

export const uploadImageMiddleware = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || "").toLowerCase().trim();
    if (IMAGE_MIMES.has(mime)) return cb(null, true);
    return cb(ApiError.badRequest("Only JPEG, PNG, or WEBP images are allowed"));
  },
}).single("file");

export const uploadOcrMiddleware = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (isAcceptedOcrFile(file)) return cb(null, true);
    return cb(ApiError.badRequest("Only PDF, JPEG, PNG, or WEBP files are supported for OCR"));
  },
}).single("file");
