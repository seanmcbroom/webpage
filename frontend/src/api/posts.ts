import { api } from "./client";

/*
 * Mirrors the backend's types (backend/src/posts/types.ts); keep them in sync.
 */

export interface Translation {
  title: string;
  description: string;
  /** Markdown */
  body: string;
}

/** A post resolved to one locale, without the body */
export interface PostSummary {
  slug: string;
  /** Locale returned (falls back to English when the requested one doesn't exist) */
  locale: string;
  locales: string[];
  title: string;
  description: string;
  cover: string | null;
  /** YYYY-MM-DD; null = draft */
  publishedAt: string | null;
  /** Hidden from the public, but keeps its publish date */
  private: boolean;
  /** ISO timestamp */
  updatedAt: string;
}

export interface PostView extends PostSummary {
  body: string;
}

export function listPosts(locale: string): Promise<PostSummary[]> {
  return api(`/posts?locale=${encodeURIComponent(locale)}`);
}

export function getPost(slug: string, locale: string): Promise<PostView> {
  return api(
    `/posts/${encodeURIComponent(slug)}?locale=${encodeURIComponent(locale)}`
  );
}
