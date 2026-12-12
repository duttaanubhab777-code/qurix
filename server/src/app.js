import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { requestIdMiddleware } from "./middleware/request-id.middleware.js";
import { applySecurityMiddleware } from "./middleware/security.middleware.js";
import { notFoundMiddleware } from "./middleware/not-found.middleware.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import apiV1Routes from "./routes/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// __dirname is <repo>/server/src -> ../../client/dist resolves to <repo>/client/dist
const clientDistDir = path.resolve(__dirname, "../../client/dist");
const clientIndexHtml = path.join(clientDistDir, "index.html");

const app = express();

// Render / reverse proxy-তে আসল client IP পাওয়ার জন্য
app.set("trust proxy", 1);

// Email Sender / Sync Domain Verification (plain text, above all other routes)
app.get("/.well-known/sync-verify.txt", (_req, res) => {
  const raw = env.SYNC_VERIFY_TOKEN?.trim();
  if (!raw) {
    return res.status(404).type("text/plain").send("Not configured");
  }
  const value = raw.startsWith("sync-verify=") ? raw : `sync-verify=${raw}`;
  return res.status(200).type("text/plain").send(value);
});

app.use(requestIdMiddleware);
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
    serializers: {
      req: (req) => ({ method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customSuccessMessage: (req, res) =>
      `${req.method} ${req.url} -> ${res.statusCode}`,
    customErrorMessage: (req, res, err) =>
      `${req.method} ${req.url} -> ${res.statusCode} (${err.message})`,
  })
);

applySecurityMiddleware(app);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

// API v1 routes
app.use("/api/v1", apiV1Routes);

// Single Render Web Service: প্রোডাকশন বিল্ড থাকলে Express থেকেই React client/dist সার্ভ করবে
if (fs.existsSync(clientIndexHtml)) {
  app.use(express.static(clientDistDir, { maxAge: "7d", index: false }));
  app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
    res.sendFile(clientIndexHtml);
  });
}

// 404 এবং সেন্ট্রাল এরর হ্যান্ডলার
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
