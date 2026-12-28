import { isIP } from "node:net";

/**
 * Render puts Cloudflare and its own load balancer in front of the app, so
 * `req.ip` with one trusted hop can be a proxy address. Cloudflare sends the
 * visitor's address in CF-Connecting-IP. The header is only trusted on Render,
 * where clients cannot reach the app directly.
 */
export const clientIp = (req, _res, next) => {
  const header = process.env.RENDER ? req.headers["cf-connecting-ip"] : "";
  const raw = (isIP(header || "") ? header : req.ip || req.socket?.remoteAddress) || "";
  Object.defineProperty(req, "ip", { value: raw.replace(/^::ffff:/, ""), configurable: true });
  next();
};
