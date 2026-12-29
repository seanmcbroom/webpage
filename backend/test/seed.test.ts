import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { afterEach, describe, expect, it } from "vitest";

import { openDatabase } from "../src/db.js";
import { normalizeDate, parseFrontmatter } from "../src/posts/frontmatter.js";
import { PostRepository } from "../src/posts/repository.js";
import { readSeedPosts, seedIfNeeded } from "../src/posts/seed.js";
import { tempDir } from "./helpers.js";

const REAL_SEED_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../seed",
);
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

const dirs: string[] = [];

function makeDir(): string {
  const dir = tempDir();

  dirs.push(dir);

  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("frontmatter", () => {
  it("keeps colons inside values and strips quotes", () => {
    const { data, body } = parseFrontmatter(
      '---\ntitle: "Whisper: a how-to"\nurl: https://example.com\n---\n\nBody: text\n',
    );

    expect(data).toEqual({
      title: "Whisper: a how-to",
      url: "https://example.com",
    });
    expect(body).toBe("Body: text");
  });

  it("treats a file without frontmatter as all body", () => {
    expect(parseFrontmatter("# Just text")).toEqual({
      data: {},
      body: "# Just text",
    });
  });

  it("normalizes unpadded dates", () => {
    expect(normalizeDate("2026-1-8")).toBe("2026-01-08");
    expect(normalizeDate("2026-02-11")).toBe("2026-02-11");
    expect(normalizeDate("Feb 11")).toBeUndefined();
  });
});

describe("seeding", () => {
  it("imports the repository's seed posts", () => {
    const uploads = makeDir();
    const posts = readSeedPosts(REAL_SEED_DIR, uploads);
    const subtitles = posts.find(
      (p) => p.input.slug === "generating-japanese-subtitles",
    )!;

    expect(posts.map((p) => p.input.slug).sort()).toEqual([
      "generating-japanese-subtitles",
      "purchasing-keitai",
    ]);
    expect(posts.filter((p) => p.private).map((p) => p.input.slug)).toEqual([
      "purchasing-keitai",
    ]);
    expect(subtitles.input.publishedAt).toBe("2026-01-18");
    expect(subtitles.updatedAt).toBe("2026-02-09T12:00:00.000Z");

    const body = subtitles.input.translations.en.body;

    // Images were uploaded and references rewritten
    expect(body).not.toContain("kitsunekko_example.webp");
    expect(body).toMatch(
      /!\[Subtitle release site\]\(\/uploads\/[0-9a-f]{20}\.webp "An example of a subtitle release site"\)/,
    );
    expect(fs.readdirSync(uploads)).toHaveLength(2);
  });

  it("seeds an empty database once, and never again", () => {
    const seedDir = makeDir();
    const uploads = makeDir();
    const postDir = path.join(seedDir, "posts", "a-post");

    fs.mkdirSync(postDir, { recursive: true });
    fs.writeFileSync(path.join(postDir, "photo.png"), PNG);
    fs.writeFileSync(
      path.join(postDir, "en.md"),
      '---\ntitle: A post\ndate: 2026-3-1\ncover: photo.png\n---\n![p](photo.png "cap")\n<img src="photo.png">\n',
    );
    fs.writeFileSync(
      path.join(postDir, "ja.md"),
      "---\ntitle: 投稿\n---\n本文\n",
    );

    const db = openDatabase(":memory:");
    const repo = new PostRepository(db);

    expect(seedIfNeeded(db, seedDir, uploads)).toBe(1);

    const doc = repo.getDocument("a-post")!;

    expect(doc.publishedAt).toBe("2026-03-01");
    expect(doc.cover).toMatch(/^\/uploads\/[0-9a-f]{20}\.png$/);
    expect(doc.translations.en.body).toBe(
      `![p](${doc.cover} "cap")\n<img src="${doc.cover}">`,
    );
    expect(doc.translations.ja).toEqual({
      title: "投稿",
      description: "",
      body: "本文",
    });

    // Deleting everything doesn't bring the seed back on the next start
    repo.delete("a-post");
    expect(seedIfNeeded(db, seedDir, uploads)).toBe(0);
    expect(repo.count()).toBe(0);
  });

  it("imports private posts hidden, with their date", () => {
    const db = openDatabase(":memory:");
    const repo = new PostRepository(db);

    seedIfNeeded(db, REAL_SEED_DIR, makeDir());

    expect(repo.list().map((p) => p.slug)).toEqual([
      "generating-japanese-subtitles",
    ]);
    expect(repo.getDocument("purchasing-keitai")).toMatchObject({
      private: true,
      publishedAt: "2026-02-11",
    });
  });

  it("imports draft posts unpublished", () => {
    const seedDir = makeDir();
    const postDir = path.join(seedDir, "posts", "wip");

    fs.mkdirSync(postDir, { recursive: true });
    fs.writeFileSync(
      path.join(postDir, "en.md"),
      "---\ntitle: WIP\ndate: 2026-03-01\ndraft: true\n---\nSoon\n",
    );

    expect(readSeedPosts(seedDir, makeDir())[0].input.publishedAt).toBeNull();
  });
});
