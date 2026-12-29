/** One language version of a post */
export interface Translation {
  title: string;
  description: string;
  /** Markdown */
  body: string;
}

/** Everything stored for a post (admin/editor shape) */
export interface PostDocument {
  slug: string;
  /** Image URL used for link previews; falls back to the first image in the body */
  cover: string | null;
  /** YYYY-MM-DD; null = draft */
  publishedAt: string | null;
  /** Hidden from the public, but keeps its publish date. Drafts are never private. */
  private: boolean;
  createdAt: string;
  updatedAt: string;
  translations: Record<string, Translation>;
}

/** A post resolved to one locale, without the body (list views) */
export interface PostSummary {
  slug: string;
  /** Locale actually returned (may differ from the one requested) */
  locale: string;
  /** All locales this post is available in */
  locales: string[];
  title: string;
  description: string;
  cover: string | null;
  publishedAt: string | null;
  private: boolean;
  updatedAt: string;
}

/** A post resolved to one locale, with its body */
export interface PostView extends PostSummary {
  body: string;
}

/** What the editor sends to create or replace a post */
export interface PostInput {
  slug: string;
  cover: string | null;
  publishedAt: string | null;
  translations: Record<string, Translation>;
}

export const DEFAULT_LOCALE = "en";
