import type { NextFunction, Request, Response } from "express";

import type { Config } from "../config.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence in depth (the session cookie is already SameSite=Strict): state-changing
 * requests must come from a page on this site, judged by the Origin header browsers send.
 */
export function requireSameOrigin(config: Config) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(req.method)) {
      next();

      return;
    }

    const origin = req.headers.origin;
    let host: string | undefined;

    try {
      host = origin ? new URL(origin).host : undefined;
    } catch {
      host = undefined;
    }

    const allowed = new Set(
      [
        config.publicUrl.host,
        req.headers.host,
        // set by reverse proxies; only trusted when TRUST_PROXY is configured
        config.trustProxy ? req.headers["x-forwarded-host"] : undefined,
      ].filter((h): h is string => typeof h === "string"),
    );

    if (!host || !allowed.has(host)) {
      res.status(403).json({ error: "Cross-origin request refused" });

      return;
    }

    next();
  };
}
