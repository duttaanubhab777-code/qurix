import helmet from "helmet";
import compression from "compression";
import { corsMiddleware } from "../config/cors.js";

export const applySecurityMiddleware = (app) => {
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(corsMiddleware);
  app.use(compression());
};
