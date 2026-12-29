import fs from "fs";
import path from "path";

import type { Database } from "../db.js";
import { getMeta, setMeta, transaction } from "../db.js";
import { detectImageType, storeImage } from "../uploads/storage.js";
import { normalizeDate, parseFrontmatter } from "./frontmatter.js";
import { PostRepository } from "./repository.js";
import type { PostInput } from "./types.js";
import { isValidDate, isValidSlug, parsePostInput } from "./validation.js";

const SEEDED_KEY = "seeded";

/** Relative image references: ![alt](file.webp "caption") and src="file.webp" */
const IMAGE_REF = /(!\[[^\]]*\]\()([^)\s]+)|(\bsrc=["'])([^"']+)/g;

function isRelative(ref: string): boolean {
  return !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(ref);
}

/** Upload an image the post references from its own folder; returns its /uploads/ URL */
function importImage(
  ref: string,
  postDir: string,
  uploadsDir: string,
): string | undefined {
  const file = path.join(postDir, ref);

  if (!isRelative(ref) || !fs.existsSync(file)) return undefined;

  const data = fs.readFileSync(file);
  const type = detectImageType(data);

  if (!type) throw new Error(`Seed image is not a supported image: ${file}`);

  return storeImage(uploadsDir, data, type);
}

/** Point the post's relative image references at their uploaded copies */
function importImages(
  markdown: string,
  postDir: string,
  uploadsDir: string,
): string {
  return markdown.replace(
    IMAGE_REF,
    (
      whole,
      mdPrefix?: string,
      mdRef?: string,
      srcPrefix?: string,
      srcRef?: string,
    ) => {
      const url = importImage(mdRef ?? srcRef ?? "", postDir, uploadsDir);

      return url ? `${mdPrefix ?? srcPrefix}${url}` : whole;
    },
  );
}

/** Read `<seedDir>/posts/<slug>/<locale>.md` folders into post inputs */
export function readSeedPosts(
  seedDir: string,
  uploadsDir: string,
): {
  input: PostInput;
  private: boolean;
  createdAt?: string;
  updatedAt?: string;
}[] {
  const postsDir = path.join(seedDir, "posts");

  if (!fs.existsSync(postsDir)) return [];

  return fs
    .readdirSync(postsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isValidSlug(entry.name))
    .map((entry) => {
      const postDir = path.join(postsDir, entry.name);
      const translations: PostInput["translations"] = {};
      let publishedAt: string | undefined;
      let updatedAt: string | undefined;
      let cover: string | null = null;
      let draft = false;
      let isPrivate = false;

      for (const file of fs
        .readdirSync(postDir)
        .filter((f) => f.endsWith(".md"))) {
        const locale = file.replace(/\.md$/, "");
        const { data, body } = parseFrontmatter(
          fs.readFileSync(path.join(postDir, file), "utf8"),
        );

        translations[locale] = {
          title: data.title ?? "",
          description: data.description ?? "",
          body: importImages(body, postDir, uploadsDir),
        };
        // `upload`/`update` are the keys the original bundled posts used
        publishedAt ??= normalizeDate(data.date ?? data.upload);
        updatedAt ??= normalizeDate(data.updated ?? data.update);
        draft ||= data.draft === "true";
        isPrivate ||= data.private === "true";

        if (data.cover && !cover) {
          cover = importImage(data.cover, postDir, uploadsDir) ?? data.cover;
        }
      }

      if (publishedAt && !isValidDate(publishedAt)) {
        throw new Error(
          `Invalid date in seed post ${entry.name}: ${publishedAt}`,
        );
      }

      const input = parsePostInput({
        slug: entry.name,
        cover,
        publishedAt: draft ? null : (publishedAt ?? null),
        translations,
      });

      return {
        input,
        private: isPrivate,
        createdAt: publishedAt && `${publishedAt}T12:00:00.000Z`,
        updatedAt:
          (updatedAt ?? publishedAt) &&
          `${updatedAt ?? publishedAt}T12:00:00.000Z`,
      };
    });
}

/**
 * Import the seed posts the first time the site starts with this database. Runs once:
 * deleting every post later doesn't bring them back.
 */
export function seedIfNeeded(
  db: Database,
  seedDir: string,
  uploadsDir: string,
): number {
  if (getMeta(db, SEEDED_KEY)) return 0;

  const repo = new PostRepository(db);
  const posts = repo.count() === 0 ? readSeedPosts(seedDir, uploadsDir) : [];

  transaction(db, () => {
    for (const { input, private: isPrivate, createdAt, updatedAt } of posts) {
      repo.create(input, { createdAt, now: updatedAt, private: isPrivate });
    }

    setMeta(db, SEEDED_KEY, new Date().toISOString());
  });

  return posts.length;
}
