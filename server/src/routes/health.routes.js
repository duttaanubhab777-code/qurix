import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import mongoose from "mongoose";
import { ApiResponse } from "../utils/ApiResponse.js";
import { getAppSettings } from "../models/app-setting.model.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let appVersion = "1.0.0";
try {
  const pkgPath = path.resolve(__dirname, "../../package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  if (pkg?.version) appVersion = pkg.version;
} catch {
  // fallback to default version
}

const router = Router();

const DB_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

router.get("/", async (req, res) => {
  const dbState = DB_STATES[mongoose.connection.readyState] || "unknown";
  let dbPingOk = false;
  let dbPingMs = null;

  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    const start = Date.now();
    try {
      await Promise.race([
        mongoose.connection.db.admin().ping(),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("DB ping timeout")), 2000)
        ),
      ]);
      dbPingOk = true;
      dbPingMs = Date.now() - start;
    } catch {
      dbPingOk = false;
    }
  }

  const isHealthy = mongoose.connection.readyState === 1 && dbPingOk;
  const mem = process.memoryUsage();

  return ApiResponse.send(
    res,
    isHealthy ? 200 : 503,
    isHealthy ? "Qurix API is healthy" : "Qurix API is degraded",
    {
      status: isHealthy ? "ok" : "degraded",
      version: appVersion,
      database: dbState,
      dbPingOk,
      dbPingMs,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / 1024 / 1024),
        heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      },
      requestId: req.id || null,
      timestamp: new Date().toISOString(),
    }
  );
});

// Public: lets the client show the maintenance screen (bypasses the maintenance gate)
router.get("/maintenance", async (_req, res, next) => {
  try {
    const { maintenanceMode, maintenanceMessage } = await getAppSettings();
    res.set("Cache-Control", "no-store");
    return ApiResponse.send(res, 200, "Maintenance status", { maintenanceMode, maintenanceMessage });
  } catch (error) {
    return next(error);
  }
});

export default router;
