import express from "express";
import type { ErrorRequestHandler, Express } from "express";
import fs from "fs";
import path from "path";

import { LoginThrottle } from "./auth/throttle.js";
import type { Config } from "./config.js";
import type { Database } from "./db.js";
import { PostRepository } from "./posts/repository.js";
import { authRouter, requireAdmin } from "./routes/auth.js";
import { requireSameOrigin } from "./routes/middleware.js";
import { adminPostsRouter, publicPostsRouter } from "./routes/posts.js";
import { adminUploadsRouter, serveUploads } from "./routes/uploads.js";
import { Seo } from "./seo.js";

export interface AppDependencies {
  config: Config;
  db: Database;
  /** Defaults to `<dataDir>/uploads` */
  uploadsDir?: string;
  throttle?: LoginThrottle;
}

export function uploadsDirFor(config: Config): string {
  return path.join(config.dataDir, "uploads");
}

const SITE_CSP =
  "default-src 'self' 'unsafe-inline'; " +
  "img-src 'self' https: data:; " +
  "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; " +
  "font-src 'self' https://fonts.gstatic.com data:;";

function apiRouter(deps: Required<AppDependencies>): express.Router {
  const { config, db, uploadsDir, throttle } = deps;
  const posts = new PostRepository(db);
  const api = express.Router();
  const admin = express.Router();

  api.use(requireSameOrigin(config));
  api.use((req, res, next) => {
    // Responses depend on the session cookie; never let a cache share them
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // Uploads parse their own (raw) body; everything else is JSON
  admin.use(requireAdmin(config));
  admin.use("/uploads", adminUploadsRouter(uploadsDir));
  admin.use(express.json({ limit: "2mb" }));
  admin.use("/posts", adminPostsRouter(posts));

  api.use(
    "/auth",
    express.json({ limit: "10kb" }),
    authRouter(config, throttle),
  );
  api.use("/posts", publicPostsRouter(posts));
  api.use("/admin", admin);

  api.use((req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  const errors: ErrorRequestHandler = (error, req, res, _next) => {
    const status: number =
      typeof error?.status === "number" ? error.status : 500;

    if (status >= 500) console.error("[api]", error);

    const message =
      status === 413
        ? "Request too large"
        : status === 400
          ? "Malformed request body"
          : "Something went wrong";

    res.status(status).json({ error: message });
  };

  api.use(errors);

  return api;
}

function mountFrontend(app: Express, { config, db }: AppDependencies): void {
  const { frontendDir } = config;
  const indexHtml = fs.readFileSync(
    path.join(frontendDir, "index.html"),
    "utf8",
  );
  const seo = Seo.load(
    frontendDir,
    new PostRepository(db),
    config.publicUrl.origin,
  );

  if (seo) {
    app.get("/sitemap.xml", (req, res) => {
      res.type("application/xml").send(seo.sitemap());
    });
  }

  // Vite's hashed build output: safe to cache forever. Missing files are a 404, not the SPA.
  app.use(
    "/assets",
    express.static(path.join(frontendDir, "assets"), {
      fallthrough: false,
      immutable: true,
      maxAge: "1y",
    }),
  );

  // Other build files (robots.txt, ...); index.html is handled below
  app.use(express.static(frontendDir, { index: false, maxAge: "1h" }));

  // Serve the app for all other requests (client-side routes)
  app.use((req, res) => {
    // A request for a missing file (e.g. /foo.png) shouldn't get the SPA with a 200
    if (path.extname(req.path)) {
      res.sendStatus(404);

      return;
    }

    // Always revalidate, so a deploy is picked up immediately
    res.setHeader("Cache-Control", "no-cache");

    // The editor's pages have nothing worth indexing
    if (req.path === "/admin" || req.path.startsWith("/admin/")) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res.type("html").send(indexHtml);

      return;
    }

    const page = seo?.page(req.path);

    // A real 404 makes search engines drop pages that are gone; the app still explains
    if (seo && !page) res.status(404);

    res
      .type("html")
      .send(seo && page ? seo.render(indexHtml, page) : indexHtml);
  });
}

export function createApp(deps: AppDependencies): Express {
  const full: Required<AppDependencies> = {
    uploadsDir: uploadsDirFor(deps.config),
    throttle: new LoginThrottle(),
    ...deps,
  };
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", full.config.trustProxy);

  app.use((req, res, next) => {
    res.setHeader("Content-Security-Policy", SITE_CSP);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.use("/api", apiRouter(full));
  app.use("/uploads", serveUploads(full.uploadsDir));

  if (fs.existsSync(path.join(full.config.frontendDir, "index.html"))) {
    mountFrontend(app, full);
  }

  return app;
}
