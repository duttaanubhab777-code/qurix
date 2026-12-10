import express from "express";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { logger } from "./config/logger.js";
import { requestIdMiddleware } from "./middleware/request-id.middleware.js";
import { applySecurityMiddleware } from "./middleware/security.middleware.js";
import { notFoundMiddleware } from "./middleware/not-found.middleware.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import apiV1Routes from "./routes/index.js";

const app = express();

// Render / reverse proxy-তে আসল client IP পাওয়ার জন্য
app.set("trust proxy", 1);

app.use(requestIdMiddleware);
app.use(
    pinoHttp({
        logger,
        genReqId: req => req.id,
        serializers: {
            req: req => ({ method: req.method, url: req.url }),
            res: res => ({ statusCode: res.statusCode })
        },
        customSuccessMessage: (req, res) =>
            `${req.method} ${req.url} -> ${res.statusCode}`,
        customErrorMessage: (req, res, err) =>
            `${req.method} ${req.url} -> ${res.statusCode} (${err.message})`
    })
);

applySecurityMiddleware(app);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

// API v1 routes
app.use("/api/v1", apiV1Routes);

// 404 এবং সেন্ট্রাল এরর হ্যান্ডলার
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
