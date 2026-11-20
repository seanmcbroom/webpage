import type { NextFunction, Request, Response } from "express";
import { Router } from "express";

import { verifyPassword } from "../auth/password.js";
import {
  clearedSessionCookie,
  createSessionToken,
  readCookie,
  SESSION_COOKIE,
  sessionCookie,
  verifySessionToken,
} from "../auth/session.js";
import type { LoginThrottle } from "../auth/throttle.js";
import type { Config } from "../config.js";
import { adminEnabled } from "../config.js";

export function isAdmin(req: Request, config: Config): boolean {
  return (
    adminEnabled(config) &&
    verifySessionToken(
      readCookie(req.headers.cookie, SESSION_COOKIE),
      config.sessionSecret!,
    )
  );
}

/** 401 unless the request carries a valid admin session (503 when admin is not configured) */
export function requireAdmin(config: Config) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!adminEnabled(config)) {
      res.status(503).json({ error: "The editor is not configured" });

      return;
    }

    if (!isAdmin(req, config)) {
      res.status(401).json({ error: "Not signed in" });

      return;
    }

    next();
  };
}

export function authRouter(config: Config, throttle: LoginThrottle): Router {
  const router = Router();
  const secure = config.publicUrl.protocol === "https:";

  router.get("/me", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ enabled: adminEnabled(config), admin: isAdmin(req, config) });
  });

  router.post("/login", async (req, res) => {
    if (!adminEnabled(config)) {
      res.status(503).json({ error: "The editor is not configured" });

      return;
    }

    const key = req.ip ?? "unknown";
    const wait = throttle.retryAfter(key);

    if (wait > 0) {
      res.setHeader("Retry-After", String(Math.ceil(wait / 1000)));
      res
        .status(429)
        .json({ error: "Too many failed attempts, try again later" });

      return;
    }

    const password: unknown = req.body?.password;

    if (
      typeof password !== "string" ||
      !(await verifyPassword(password, config.adminPasswordHash!))
    ) {
      throttle.fail(key);
      res.status(401).json({ error: "Wrong password" });

      return;
    }

    throttle.succeed(key);
    res.setHeader(
      "Set-Cookie",
      sessionCookie(createSessionToken(config.sessionSecret!), secure),
    );
    res.json({ enabled: true, admin: true });
  });

  router.post("/logout", (req, res) => {
    res.setHeader("Set-Cookie", clearedSessionCookie(secure));
    res.status(204).end();
  });

  return router;
}
