import helmet from "helmet";
import compression from "compression";
import { corsMiddleware, isAllowedOrigin } from "../config/cors.js";
import { ApiError } from "../utils/ApiError.js";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Defense-in-depth CSRF check for cookie-authenticated cross-origin browsers:
 * rejects unsafe methods whose Origin or Sec-Fetch-Site indicates an untrusted cross-site caller.
 */
export const csrfOriginGuard = (req, _res, next) => {
  if (!UNSAFE_METHODS.has(req.method)) return next();

  const origin = req.headers.origin;
  if (origin && !isAllowedOrigin(origin, req)) {
    return next(ApiError.forbidden("Cross-origin request blocked"));
  }

  const secFetchSite = String(req.headers["sec-fetch-site"] || "").toLowerCase();
  if (secFetchSite === "cross-site" && (!origin || !isAllowedOrigin(origin, req))) {
    return next(ApiError.forbidden("Cross-site state-changing request blocked"));
  }

  return next();
};

export const applySecurityMiddleware = (app) => {
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        reportOnly: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
          connectSrc: ["'self'", "https://res.cloudinary.com"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(corsMiddleware);
  app.use(csrfOriginGuard);
  app.use(compression());
};
