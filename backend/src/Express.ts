import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import { log } from "./util/log.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const port = 4882;
const app = express();
const router = express.Router();
const vueBuildPath = path.normalize(path.join(__dirname, "frontend-build"));
const indexHtmlPath = path.join(vueBuildPath, "index.html");

// Serve API routes
app.use(router);

// Security headers for every response
app.use((req, res, next) => {
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self' 'unsafe-inline'; " +
      "img-src 'self' https: data:; " +
      "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; " +
      "font-src 'self' https://fonts.gstatic.com data:;",
  );

  next();
});

// Vite's hashed build output: safe to cache forever. Missing files are a 404, not the SPA.
app.use(
  "/assets",
  express.static(path.join(vueBuildPath, "assets"), {
    fallthrough: false,
    immutable: true,
    maxAge: "1y",
    setHeaders: (res, filePath) => {
      // Copied as-is (not content-hashed), so they must be able to change
      if (filePath.includes(`${path.sep}static-images${path.sep}`)) {
        res.setHeader("Cache-Control", "public, max-age=86400");
      }
    },
  }),
);

// Other build files (robots.txt, sitemap.xml, ...); index.html is handled below
app.use(express.static(vueBuildPath, { index: false, maxAge: "1h" }));

// Serve the app for all other requests (client-side routes)
app.use((req, res) => {
  // A request for a missing file (e.g. /foo.png) shouldn't get the SPA with a 200
  if (path.extname(req.path)) {
    res.sendStatus(404);

    return;
  }

  // Always revalidate, so a deploy is picked up immediately
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(indexHtmlPath);
});

app.listen(port, () =>
  log(`[Express] Listening on port ${port} [http://localhost:${port}]`, {
    textColor: "blue",
  }),
);
