import fs from "fs";
import path from "path";

import type { PostRepository } from "./posts/repository.js";

/*
 * What search engines need from the HTML itself: the page's language, title and
 * description, its canonical URL, and where its other languages are. The browser app sets
 * the title and description too, but not every crawler runs it.
 */

const SITE_NAME = "Sean McBroom";

/** Written by frontend/scripts/generateSeo.ts */
interface SeoData {
  defaultLocale: string;
  /** URL prefix of each language that isn't at the root, e.g. { ja: "/jp" } */
  prefixes: Record<string, string>;
  /** Static pages: path → locale → text */
  pages: Record<string, Record<string, { title: string; description: string }>>;
}

interface Page {
  /** Language of the page around the content */
  locale: string;
  title: string;
  description: string;
  canonical: string;
  /** Language → URL */
  alternates: [string, string][];
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const upperFirst = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

export class Seo {
  private constructor(
    private readonly data: SeoData,
    private readonly posts: PostRepository,
    private readonly origin: string,
  ) {}

  /** Undefined when the frontend build has no seo.json */
  static load(
    frontendDir: string,
    posts: PostRepository,
    origin: string,
  ): Seo | undefined {
    const file = path.join(frontendDir, "seo.json");

    if (!fs.existsSync(file)) return undefined;

    return new Seo(
      JSON.parse(fs.readFileSync(file, "utf8")) as SeoData,
      posts,
      origin,
    );
  }

  /** The public page at a path; undefined when there is none (or the post isn't public) */
  page(pathname: string): Page | undefined {
    const { locale, base } = this.parse(pathname);
    const text = Object.hasOwn(this.data.pages, base)
      ? this.data.pages[base]
      : undefined;

    if (text) {
      return {
        locale,
        ...text[locale],
        canonical: this.url(base, locale),
        alternates: this.alternates(base, Object.keys(text)),
      };
    }

    const slug = /^\/posts\/([a-z0-9-]+)$/.exec(base)?.[1];
    const post = slug ? this.posts.get(slug, { locale }) : undefined;

    if (!post) return undefined;

    return {
      locale,
      title: post.title,
      description: post.description,
      // Not translated: the page shows the original, so point to that one
      canonical: this.url(base, post.locale),
      alternates: this.alternates(base, post.locales),
    };
  }

  /** index.html with a page's language and tags filled in */
  render(html: string, page: Page): string {
    const title = `${upperFirst(page.title)} | ${SITE_NAME}`;
    const tags = [
      `<title>${escapeHtml(title)}</title>`,
      page.description &&
        `<meta name="description" content="${escapeHtml(page.description)}">`,
      `<link rel="canonical" href="${escapeHtml(page.canonical)}">`,
      ...page.alternates.map(
        ([lang, url]) =>
          `<link rel="alternate" hreflang="${lang}" href="${escapeHtml(url)}">`,
      ),
    ].filter(Boolean);

    return html
      .replace(/<html lang="[^"]*"/, () => `<html lang="${page.locale}"`)
      .replace(/<title>[^<]*<\/title>/, () => tags.join("\n  "));
  }

  sitemap(): string {
    const entries = [
      ...Object.entries(this.data.pages).map(([base, text]) => ({
        base,
        locales: Object.keys(text),
        lastmod: undefined as string | undefined,
      })),
      ...this.posts.list().map((post) => ({
        base: `/posts/${post.slug}`,
        locales: post.locales.filter((l) => this.isKnown(l)),
        lastmod: post.updatedAt,
      })),
    ];

    const urls = entries.flatMap(({ base, locales, lastmod }) =>
      locales.map((locale) =>
        [
          "  <url>",
          `    <loc>${escapeHtml(this.url(base, locale))}</loc>`,
          lastmod && `    <lastmod>${lastmod}</lastmod>`,
          ...this.alternates(base, locales).map(
            ([lang, url]) =>
              `    <xhtml:link rel="alternate" hreflang="${lang}" href="${escapeHtml(url)}"/>`,
          ),
          "  </url>",
        ]
          .filter(Boolean)
          .join("\n"),
      ),
    );

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>
`;
  }

  private isKnown(locale: string): boolean {
    return (
      locale === this.data.defaultLocale ||
      Object.hasOwn(this.data.prefixes, locale)
    );
  }

  private parse(pathname: string): { locale: string; base: string } {
    const clean = pathname.replace(/\/+$/, "") || "/";

    for (const [locale, prefix] of Object.entries(this.data.prefixes)) {
      if (clean === prefix || clean.startsWith(`${prefix}/`)) {
        return { locale, base: clean.slice(prefix.length) || "/" };
      }
    }

    return { locale: this.data.defaultLocale, base: clean };
  }

  private url(base: string, locale: string): string {
    return `${this.origin}${this.data.prefixes[locale] ?? ""}${base}`;
  }

  /** Every language of a page, plus the one for everybody else. Empty with just one. */
  private alternates(base: string, locales: string[]): [string, string][] {
    const known = locales.filter((l) => this.isKnown(l));

    if (known.length < 2) return [];

    const links = known.map((l): [string, string] => [l, this.url(base, l)]);

    return known.includes(this.data.defaultLocale)
      ? [...links, ["x-default", this.url(base, this.data.defaultLocale)]]
      : links;
  }
}
