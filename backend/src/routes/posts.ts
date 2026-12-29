import type { Request, Response } from "express";
import { Router } from "express";

import { SlugConflictError } from "../posts/repository.js";
import type { PostRepository } from "../posts/repository.js";
import { parsePostInput, ValidationError } from "../posts/validation.js";

function localeParam(req: Request): string | undefined {
  const locale = req.query.locale;

  return typeof locale === "string" && locale ? locale : undefined;
}

function sendWriteError(res: Response, error: unknown): void {
  if (error instanceof ValidationError) {
    res.status(400).json({ error: error.message });

    return;
  }

  if (error instanceof SlugConflictError) {
    res.status(409).json({ error: error.message });

    return;
  }

  throw error;
}

/** Public, read-only: published posts that aren't private */
export function publicPostsRouter(posts: PostRepository): Router {
  const router = Router();

  router.get("/", (req, res) => {
    res.json(posts.list({ locale: localeParam(req) }));
  });

  router.get("/:slug", (req, res) => {
    const post = posts.get(req.params.slug, { locale: localeParam(req) });

    if (!post) {
      res.status(404).json({ error: "Post not found" });

      return;
    }

    res.json(post);
  });

  return router;
}

/** Admin (mounted behind requireAdmin): drafts, full documents and writes */
export function adminPostsRouter(posts: PostRepository): Router {
  const router = Router();

  router.get("/", (req, res) => {
    res.json(posts.list({ locale: localeParam(req), includeHidden: true }));
  });

  router.get("/:slug", (req, res) => {
    const post = posts.getDocument(req.params.slug);

    if (!post) {
      res.status(404).json({ error: "Post not found" });

      return;
    }

    res.json(post);
  });

  router.post("/", (req, res) => {
    try {
      res.status(201).json(posts.create(parsePostInput(req.body)));
    } catch (error) {
      sendWriteError(res, error);
    }
  });

  router.put("/:slug", (req, res) => {
    try {
      const post = posts.update(req.params.slug, parsePostInput(req.body));

      if (!post) {
        res.status(404).json({ error: "Post not found" });

        return;
      }

      res.json(post);
    } catch (error) {
      sendWriteError(res, error);
    }
  });

  // Body: { private: boolean }
  router.patch("/:slug", (req, res) => {
    const isPrivate: unknown = req.body?.private;

    if (typeof isPrivate !== "boolean") {
      res.status(400).json({ error: "private must be true or false" });

      return;
    }

    const post = posts.setPrivate(req.params.slug, isPrivate);

    if (!post) {
      res.status(404).json({ error: "Published post not found" });

      return;
    }

    res.json(post);
  });

  router.delete("/:slug", (req, res) => {
    if (!posts.delete(req.params.slug)) {
      res.status(404).json({ error: "Post not found" });

      return;
    }

    res.status(204).end();
  });

  return router;
}
