import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PostRepository } from "../src/posts/repository.js";
import type { TestServer } from "./helpers.js";
import { startServer, tempDir } from "./helpers.js";

let server: TestServer;
let frontendDir: string;

const get = async (route: string) => {
  const res = await fetch(server.base + route);

  return { status: res.status, headers: res.headers, html: await res.text() };
};

beforeAll(async () => {
  frontendDir = tempDir();
  fs.writeFileSync(
    path.join(frontendDir, "index.html"),
    '<!doctype html><html lang="en"><head><title>SPA</title></head></html>',
  );
  fs.writeFileSync(
    path.join(frontendDir, "seo.json"),
    JSON.stringify({
      defaultLocale: "en",
      prefixes: { ja: "/jp" },
      pages: {
        "/": {
          en: { title: "home", description: "Hi" },
          ja: { title: "ホーム", description: "どうも" },
        },
        "/about": {
          en: { title: "about", description: 'Me & "you"' },
          ja: { title: "自分のこと", description: "紹介" },
        },
      },
    }),
  );
  server = await startServer({
    frontendDir,
    publicUrl: new URL("https://example.com"),
  });

  const posts = new PostRepository(server.db);
  const en = { title: "a <post>", description: "", body: "Hi" };
  const add = (slug: string, translations = {}, isPrivate = false) =>
    posts.create(
      {
        slug,
        cover: null,
        publishedAt: "2026-01-18",
        translations: { en, ...translations },
      },
      { now: "2026-02-09T12:00:00.000Z", private: isPrivate },
    );

  add("english-only");
  add("both", { ja: { title: "投稿", description: "説明", body: "やあ" } });
  add("hidden", {}, true);
});

afterAll(async () => {
  await server.close();
  fs.rmSync(frontendDir, { recursive: true, force: true });
});

describe("page tags", () => {
  it("fills in each language's own page", async () => {
    const en = await get("/about");
    const ja = await get("/jp/about");

    expect(en.html).toContain('<html lang="en"');
    expect(en.html).toContain("<title>About | Sean McBroom</title>");
    expect(en.html).toContain('content="Me &amp; &quot;you&quot;"');
    expect(en.html).toContain(
      '<link rel="canonical" href="https://example.com/about">',
    );

    expect(ja.html).toContain('<html lang="ja"');
    expect(ja.html).toContain("<title>自分のこと | Sean McBroom</title>");
    expect(ja.html).toContain(
      '<link rel="canonical" href="https://example.com/jp/about">',
    );

    for (const { html } of [en, ja]) {
      expect(html).toContain(
        '<link rel="alternate" hreflang="en" href="https://example.com/about">',
      );
      expect(html).toContain(
        '<link rel="alternate" hreflang="ja" href="https://example.com/jp/about">',
      );
      expect(html).toContain(
        '<link rel="alternate" hreflang="x-default" href="https://example.com/about">',
      );
    }
  });

  it("treats /jp and /jp/ as the same page", async () => {
    for (const route of ["/jp", "/jp/"]) {
      expect((await get(route)).html).toContain(
        '<link rel="canonical" href="https://example.com/jp/">',
      );
    }
  });

  it("points an untranslated post to the original", async () => {
    const { status, html } = await get("/jp/posts/english-only");

    expect(status).toBe(200);
    expect(html).toContain("<title>A &lt;post&gt; | Sean McBroom</title>");
    expect(html).toContain(
      '<link rel="canonical" href="https://example.com/posts/english-only">',
    );
    expect(html).not.toContain("hreflang");
  });

  it("answers 404 for unknown pages and posts that aren't public", async () => {
    for (const route of ["/nope", "/jp/nope", "/posts/nope", "/posts/hidden"]) {
      const { status, html } = await get(route);

      expect(status).toBe(404);
      // Still the app, which explains
      expect(html).toContain("<title>SPA</title>");
    }

    expect((await get("/admin/login")).status).toBe(200);
  });
});

describe("sitemap.xml", () => {
  it("lists every public page and post in the languages it exists in", async () => {
    const { status, headers, html } = await get("/sitemap.xml");
    const urls = [...html.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);

    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("xml");
    expect(urls.sort()).toEqual(
      [
        "https://example.com/",
        "https://example.com/jp/",
        "https://example.com/about",
        "https://example.com/jp/about",
        "https://example.com/posts/english-only",
        "https://example.com/posts/both",
        "https://example.com/jp/posts/both",
      ].sort(),
    );
    expect(html).toContain("<lastmod>2026-02-09T12:00:00.000Z</lastmod>");
  });
});
