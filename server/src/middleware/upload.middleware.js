import multer from "multer";
import { ApiError } from "../utils/ApiError.js";

const IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const OCR_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const storage = multer.memoryStorage();

export const uploadImageMiddleware = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_MIMES.has(file.mimetype)) return cb(null, true);
    return cb(ApiError.badRequest("Only JPEG, PNG, or WEBP images are allowed"));
  },
}).single("file");

export const uploadOcrMiddleware = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (OCR_MIMES.has(file.mimetype)) return cb(null, true);
    return cb(ApiError.badRequest("Only PDF, JPEG, PNG, or WEBP files are supported for OCR"));
  },
}).single("file");
