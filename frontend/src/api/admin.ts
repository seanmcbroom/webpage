import { api } from "./client";
import type { PostSummary, Translation } from "./posts";

/*
 * Editor endpoints. Types mirror backend/src/posts/types.ts; keep them in sync.
 */

export interface AuthStatus {
  /** The server has a password and session secret configured */
  enabled: boolean;
  /** This browser is signed in */
  admin: boolean;
}

/** Everything stored for a post */
export interface PostDocument {
  slug: string;
  /** Link preview image; null = the first image in the post */
  cover: string | null;
  /** YYYY-MM-DD; null = draft */
  publishedAt: string | null;
  /** Hidden from the public, but keeps its publish date. Drafts are never private. */
  private: boolean;
  createdAt: string;
  updatedAt: string;
  /** Keyed by locale ("en", "ja") */
  translations: Record<string, Translation>;
}

/** What the editor sends to create or replace a post */
export type PostInput = Pick<
  PostDocument,
  "slug" | "cover" | "publishedAt" | "translations"
>;

const postPath = (slug: string) => `/admin/posts/${encodeURIComponent(slug)}`;

export function getAuthStatus(): Promise<AuthStatus> {
  return api("/auth/me");
}

export function login(password: string): Promise<AuthStatus> {
  return api("/auth/login", { method: "POST", json: { password } });
}

export function logout(): Promise<void> {
  return api("/auth/logout", { method: "POST" });
}

/** All posts, drafts first */
export function listAllPosts(locale: string): Promise<PostSummary[]> {
  return api(`/admin/posts?locale=${encodeURIComponent(locale)}`);
}

export function getPostDocument(slug: string): Promise<PostDocument> {
  return api(postPath(slug));
}

export function createPost(input: PostInput): Promise<PostDocument> {
  return api("/admin/posts", { method: "POST", json: input });
}

/** Replace a post; `input.slug` may differ from `slug` to rename it */
export function updatePost(
  slug: string,
  input: PostInput
): Promise<PostDocument> {
  return api(postPath(slug), { method: "PUT", json: input });
}

/** Hide a published post from the public, or show it again */
export function setPostPrivate(
  slug: string,
  isPrivate: boolean
): Promise<PostDocument> {
  return api(postPath(slug), {
    method: "PATCH",
    json: { private: isPrivate }
  });
}

export function deletePost(slug: string): Promise<void> {
  return api(postPath(slug), { method: "DELETE" });
}

/** Upload an image; resolves to its URL under /uploads */
export function uploadImage(image: Blob): Promise<{ url: string }> {
  return api("/admin/uploads", {
    method: "POST",
    body: image,
    headers: { "Content-Type": image.type || "application/octet-stream" }
  });
}
