import type { PostInput, Translation } from "./types.js";

export class ValidationError extends Error {}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const LIMITS = {
  slug: 100,
  title: 200,
  description: 500,
  body: 500_000,
  cover: 2048,
};

export function isValidSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= LIMITS.slug &&
    SLUG_PATTERN.test(value)
  );
}

/** True for a real calendar date written as YYYY-MM-DD */
export function isValidDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);

  if (!match) return false;

  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));

  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(
  source: Record<string, unknown>,
  key: string,
  max: number,
  label: string,
  required = false,
): string {
  const value = source[key] ?? "";

  if (typeof value !== "string") {
    throw new ValidationError(`${label} must be a string`);
  }

  if (required && value.trim() === "") {
    throw new ValidationError(`${label} is required`);
  }

  if (value.length > max) {
    throw new ValidationError(`${label} is longer than ${max} characters`);
  }

  return value;
}

/** Validate an untrusted request body as a PostInput */
export function parsePostInput(body: unknown): PostInput {
  if (!isRecord(body)) throw new ValidationError("Expected a JSON object");

  if (!isValidSlug(body.slug)) {
    throw new ValidationError(
      "slug must be lowercase letters, numbers and single dashes (max 100 characters)",
    );
  }

  let cover: string | null = null;

  if (body.cover !== undefined && body.cover !== null && body.cover !== "") {
    cover = stringField(body, "cover", LIMITS.cover, "cover");

    // Uploaded images, site-relative paths or absolute http(s) URLs only
    if (!/^(\/(?!\/)|https?:\/\/)/.test(cover)) {
      throw new ValidationError("cover must be a site path or http(s) URL");
    }
  }

  let publishedAt: string | null = null;

  if (body.publishedAt !== undefined && body.publishedAt !== null) {
    if (
      typeof body.publishedAt !== "string" ||
      !isValidDate(body.publishedAt)
    ) {
      throw new ValidationError(
        "publishedAt must be a YYYY-MM-DD date or null",
      );
    }

    publishedAt = body.publishedAt;
  }

  if (!isRecord(body.translations)) {
    throw new ValidationError("translations must be an object keyed by locale");
  }

  const translations: Record<string, Translation> = {};

  for (const [locale, value] of Object.entries(body.translations)) {
    if (!LOCALE_PATTERN.test(locale)) {
      throw new ValidationError(`Invalid locale "${locale}"`);
    }

    if (!isRecord(value)) {
      throw new ValidationError(`translations.${locale} must be an object`);
    }

    translations[locale] = {
      title: stringField(
        value,
        "title",
        LIMITS.title,
        `translations.${locale}.title`,
        true,
      ),
      description: stringField(
        value,
        "description",
        LIMITS.description,
        `translations.${locale}.description`,
      ),
      body: stringField(
        value,
        "body",
        LIMITS.body,
        `translations.${locale}.body`,
      ),
    };
  }

  if (Object.keys(translations).length === 0) {
    throw new ValidationError("A post needs at least one translation");
  }

  return { slug: body.slug, cover, publishedAt, translations };
}
