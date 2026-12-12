import { ZodError } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { ApiError } from "../utils/ApiError.js";

const notifyErrorWebhook = (payload) => {
  const url = env.ERROR_WEBHOOK_URL?.trim();
  if (!url || env.isTest) return;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  } catch {
    // non-blocking observability hook
  }
};

export const errorMiddleware = (err, req, res, _next) => {
  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "Something went wrong";
  let errors = [];

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Validation failed";
    errors = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
  } else if (err?.name === "ValidationError") {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Database validation failed";
    errors = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err?.name === "CastError") {
    statusCode = 400;
    code = "INVALID_ID";
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE_KEY";
    const field = Object.keys(err.keyValue || {})[0] || "field";
    message = `${field} already exists`;
  } else if (err?.name === "JsonWebTokenError" || err?.name === "TokenExpiredError") {
    statusCode = 401;
    code = "INVALID_TOKEN";
    message = "Authentication token is invalid or expired";
  }

  if (statusCode >= 500) {
    logger.error({ err, requestId: req.id, path: req.originalUrl }, "Unhandled server error");
    notifyErrorWebhook({
      service: "qurix-api",
      statusCode,
      code,
      message: err?.message || message,
      requestId: req.id || null,
      method: req.method,
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
    });
  } else {
    logger.warn({ statusCode, code, requestId: req.id, path: req.originalUrl }, message);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    code,
    ...(req.id && { requestId: req.id }),
    ...(errors.length > 0 && { errors }),
    ...(env.NODE_ENV === "development" && statusCode >= 500 && { stack: err.stack }),
  });
};
