import type { Database } from "../db.js";
import { transaction } from "../db.js";
import type {
  PostDocument,
  PostInput,
  PostSummary,
  PostView,
  Translation,
} from "./types.js";
import { DEFAULT_LOCALE } from "./types.js";

export class SlugConflictError extends Error {
  constructor(slug: string) {
    super(`A post with slug "${slug}" already exists`);
  }
}

interface PostRow {
  slug: string;
  cover: string | null;
  published_at: string | null;
  private: number;
  created_at: string;
  updated_at: string;
}

interface TranslationRow extends Translation {
  slug: string;
  locale: string;
}

export interface ReadOptions {
  /** Preferred locale; falls back to the default locale, then any available one */
  locale?: string;
  /** Include drafts and private posts (admin only) */
  includeHidden?: boolean;
}

/** For importing existing posts */
export interface WriteOptions {
  now?: string;
  createdAt?: string;
  private?: boolean;
}

/** Pick the translation to show: requested locale, then the default, then the first available */
export function resolveLocale(
  available: string[],
  requested?: string,
): string | undefined {
  if (requested && available.includes(requested)) return requested;

  if (available.includes(DEFAULT_LOCALE)) return DEFAULT_LOCALE;

  return [...available].sort()[0];
}

export class PostRepository {
  constructor(private readonly db: Database) {}

  count(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM posts").get() as {
      n: number;
    };

    return row.n;
  }

  /** Posts newest first; drafts (no publish date) come first when included */
  list(options: ReadOptions = {}): PostSummary[] {
    return this.load(undefined, options).map(
      ({ body: _body, ...rest }) => rest,
    );
  }

  get(slug: string, options: ReadOptions = {}): PostView | undefined {
    return this.load(slug, options)[0];
  }

  getDocument(slug: string): PostDocument | undefined {
    const row = this.db
      .prepare("SELECT * FROM posts WHERE slug = ?")
      .get(slug) as PostRow | undefined;

    if (!row) return undefined;

    const translations: Record<string, Translation> = {};

    for (const t of this.db
      .prepare("SELECT * FROM post_translations WHERE slug = ? ORDER BY locale")
      .all(slug) as unknown as TranslationRow[]) {
      translations[t.locale] = {
        title: t.title,
        description: t.description,
        body: t.body,
      };
    }

    return {
      slug: row.slug,
      cover: row.cover,
      publishedAt: row.published_at,
      private: row.private === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      translations,
    };
  }

  create(input: PostInput, options: WriteOptions = {}): PostDocument {
    const now = options.now ?? new Date().toISOString();

    transaction(this.db, () => {
      if (this.exists(input.slug)) throw new SlugConflictError(input.slug);

      this.db
        .prepare(
          "INSERT INTO posts (slug, cover, published_at, private, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(
          input.slug,
          input.cover,
          input.publishedAt,
          input.publishedAt && options.private ? 1 : 0,
          options.createdAt ?? now,
          now,
        );
      this.writeTranslations(input.slug, input.translations);
    });

    return this.getDocument(input.slug)!;
  }

  /**
   * Replace a post (including its set of translations). `input.slug` may differ from
   * `slug` to rename it. Returns undefined when the post doesn't exist.
   *
   * A private post stays private (see setPrivate), unless it goes back to being a draft.
   */
  update(
    slug: string,
    input: PostInput,
    options: WriteOptions = {},
  ): PostDocument | undefined {
    const now = options.now ?? new Date().toISOString();

    const updated = transaction(this.db, () => {
      if (!this.exists(slug)) return false;

      if (input.slug !== slug && this.exists(input.slug)) {
        throw new SlugConflictError(input.slug);
      }

      // ON UPDATE CASCADE moves the translations along with a renamed slug
      this.db
        .prepare(
          `UPDATE posts SET slug = ?, cover = ?, published_at = ?, updated_at = ?,
             private = CASE WHEN ? THEN private ELSE 0 END
           WHERE slug = ?`,
        )
        .run(
          input.slug,
          input.cover,
          input.publishedAt,
          now,
          input.publishedAt ? 1 : 0,
          slug,
        );
      this.db
        .prepare("DELETE FROM post_translations WHERE slug = ?")
        .run(input.slug);
      this.writeTranslations(input.slug, input.translations);

      return true;
    });

    return updated ? this.getDocument(input.slug) : undefined;
  }

  /**
   * Hide a published post from the public, or show it again. Its publish and edit dates
   * don't change. Returns undefined when there's no published post with this slug.
   */
  setPrivate(slug: string, isPrivate: boolean): PostDocument | undefined {
    const { changes } = this.db
      .prepare(
        "UPDATE posts SET private = ? WHERE slug = ? AND published_at IS NOT NULL",
      )
      .run(isPrivate ? 1 : 0, slug);

    return Number(changes) > 0 ? this.getDocument(slug) : undefined;
  }

  delete(slug: string): boolean {
    return (
      Number(
        this.db.prepare("DELETE FROM posts WHERE slug = ?").run(slug).changes,
      ) > 0
    );
  }

  private exists(slug: string): boolean {
    return Boolean(
      this.db.prepare("SELECT 1 FROM posts WHERE slug = ?").get(slug),
    );
  }

  private writeTranslations(
    slug: string,
    translations: Record<string, Translation>,
  ): void {
    const insert = this.db.prepare(
      "INSERT INTO post_translations (slug, locale, title, description, body) VALUES (?, ?, ?, ?, ?)",
    );

    for (const [locale, t] of Object.entries(translations)) {
      insert.run(slug, locale, t.title, t.description, t.body);
    }
  }

  private load(slug: string | undefined, options: ReadOptions): PostView[] {
    const where: string[] = [];
    const params: string[] = [];

    if (slug !== undefined) {
      where.push("slug = ?");
      params.push(slug);
    }

    if (!options.includeHidden) {
      where.push("published_at IS NOT NULL", "private = 0");
    }

    const posts = this.db
      .prepare(
        `SELECT * FROM posts ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY published_at IS NOT NULL, published_at DESC, created_at DESC`,
      )
      .all(...params) as unknown as PostRow[];

    if (posts.length === 0) return [];

    const translations = new Map<string, TranslationRow[]>();
    const placeholders = posts.map(() => "?").join(", ");

    for (const t of this.db
      .prepare(
        `SELECT * FROM post_translations WHERE slug IN (${placeholders}) ORDER BY locale`,
      )
      .all(...posts.map((p) => p.slug)) as unknown as TranslationRow[]) {
      const list = translations.get(t.slug) ?? [];

      list.push(t);
      translations.set(t.slug, list);
    }

    return posts.flatMap((post): PostView[] => {
      const available = translations.get(post.slug) ?? [];
      const locale = resolveLocale(
        available.map((t) => t.locale),
        options.locale,
      );
      const t = available.find((x) => x.locale === locale);

      if (!t) return [];

      return [
        {
          slug: post.slug,
          locale: t.locale,
          locales: available.map((x) => x.locale),
          title: t.title,
          description: t.description,
          body: t.body,
          cover: post.cover,
          publishedAt: post.published_at,
          private: post.private === 1,
          updatedAt: post.updated_at,
        },
      ];
    });
  }
}
