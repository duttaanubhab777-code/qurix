import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { bootstrapSuperAdmins } from "./database/seeds/admin.seed.js";
import app from "./app.js";
import { getRssMb, releaseIdleOcrMemory } from "./services/upload.service.js";

let server;

const startServer = async () => {
  try {
    await connectDatabase();

    // Synchronize verified SUPER_ADMIN_EMAILS on startup (promote env list, demote removed accounts)
    const bootstrapResult = await bootstrapSuperAdmins().catch((err) => {
      logger.warn({ err }, "SUPER_ADMIN startup sync skipped");
      return null;
    });
    if (bootstrapResult?.promoted > 0 || bootstrapResult?.demoted > 0) {
      logger.info(bootstrapResult, "Synchronized SUPER_ADMIN accounts with SUPER_ADMIN_EMAILS");
    }

    // Memory watchdog (Render free = 512 MB): when RSS gets close to the limit,
    // free idle Tesseract workers and run GC (if exposed) before the platform restarts us.
    if (env.isProd) {
      const watchdog = setInterval(() => {
        const rssMb = getRssMb();
        if (rssMb >= env.OCR_MEMORY_LIMIT_MB) {
          logger.warn({ rssMb, limitMb: env.OCR_MEMORY_LIMIT_MB }, "High memory usage - releasing idle OCR workers");
          releaseIdleOcrMemory().catch(() => {});
          if (typeof global.gc === "function") global.gc();
        }
      }, 20 * 1000);
      watchdog.unref?.();
    }

    server = app.listen(env.PORT, () => {
      logger.info(
        { port: env.PORT, env: env.NODE_ENV },
        `Qurix server running on http://localhost:${env.PORT}`
      );
    });
  } catch (err) {
    logger.fatal({ err }, "Failed to start Qurix server");
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  logger.info({ signal }, "Shutting down Qurix server...");
  if (server) {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  } else {
    await disconnectDatabase();
    process.exit(0);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
