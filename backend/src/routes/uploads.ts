import express, { Router } from "express";

import {
  detectImageType,
  MAX_UPLOAD_BYTES,
  storeImage,
} from "../uploads/storage.js";

/** Admin: POST raw image bytes (any Content-Type); responds with the stored image's URL */
export function adminUploadsRouter(uploadsDir: string): Router {
  const router = Router();

  router.post(
    "/",
    express.raw({ type: () => true, limit: MAX_UPLOAD_BYTES }),
    (req, res) => {
      const data: unknown = req.body;

      if (!Buffer.isBuffer(data) || data.length === 0) {
        res
          .status(400)
          .json({ error: "Send the image file as the request body" });

        return;
      }

      const type = detectImageType(data);

      if (!type) {
        res.status(415).json({
          error: "Only PNG, JPEG, GIF, WebP and AVIF images are allowed",
        });

        return;
      }

      res.status(201).json({ url: storeImage(uploadsDir, data, type) });
    },
  );

  return router;
}

/** Public: serve uploaded images. Names are content hashes, so they never change. */
export function serveUploads(uploadsDir: string) {
  return express.static(uploadsDir, {
    fallthrough: false,
    immutable: true,
    maxAge: "1y",
    index: false,
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      // Images only; nothing in here may run script even if opened directly
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      );
    },
  });
}
