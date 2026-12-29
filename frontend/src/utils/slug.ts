/** Same rule the backend enforces (backend/src/posts/validation.ts) */
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 100;

export function isValidSlug(slug: string): boolean {
  return slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);
}

/**
 * URL slug for a title: "Héllo, World!" -> "hello-world". Only a-z and 0-9 survive,
 * so a title in Japanese gives "" and the slug has to be typed by hand.
 */
export function slugify(title: string, maxLength = 80): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // accents: é -> e
    .toLowerCase()
    .replace(/['’]/g, "") // don't -> dont, not don-t
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (slug.length <= maxLength) return slug;

  // Cut at the last whole word that fits
  const lastDash = slug.slice(0, maxLength + 1).lastIndexOf("-");

  return lastDash > 0 ? slug.slice(0, lastDash) : slug.slice(0, maxLength);
}
