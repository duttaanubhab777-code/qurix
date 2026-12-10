import helmet from "helmet";
import compression from "compression";
import { corsMiddleware } from "../config/cors.js";

export const applySecurityMiddleware = (app) => {
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(corsMiddleware);
  app.use(compression());
};
