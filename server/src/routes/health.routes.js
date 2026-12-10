import { Router } from "express";
import mongoose from "mongoose";
import { ApiResponse } from "../utils/ApiResponse.js";

const router = Router();

const DB_STATES = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

router.get("/", (_req, res) => {
  const dbState = DB_STATES[mongoose.connection.readyState] || "unknown";
  const isHealthy = mongoose.connection.readyState === 1;

  return ApiResponse.send(
    res,
    isHealthy ? 200 : 503,
    isHealthy ? "Qurix API is healthy" : "Qurix API is degraded",
    {
      status: isHealthy ? "ok" : "degraded",
      database: dbState,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    }
  );
});

export default router;
