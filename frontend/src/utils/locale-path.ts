/*
 * Every public page has one URL per language: /about in English, /jp/about in Japanese.
 * Also used at build time by scripts/generateSeo.ts.
 */

export const DEFAULT_LOCALE = "en";

/** URL prefix of each language that isn't at the root */
export const LOCALE_PREFIXES: Record<string, string> = { ja: "/jp" };

/** Split a path into its language and the path without the prefix: "/jp/about" → ja, "/about" */
export function parsePath(path: string): { locale: string; base: string } {
  for (const [locale, prefix] of Object.entries(LOCALE_PREFIXES)) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return { locale, base: path.slice(prefix.length) || "/" };
    }
  }

  return { locale: DEFAULT_LOCALE, base: path };
}

/** A page's path in the given language, whichever language `path` is in */
export function localizePath(path: string, locale: string): string {
  return `${LOCALE_PREFIXES[locale] ?? ""}${parsePath(path).base}`;
}
