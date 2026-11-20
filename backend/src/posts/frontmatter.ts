/**
 * Parse simple `key: value` frontmatter between `---` lines. Values may be quoted, and
 * may themselves contain colons ("Title: subtitle"). Not a YAML parser: no nesting or lists.
 */
export function parseFrontmatter(source: string): {
  data: Record<string, string>;
  body: string;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);

  if (!match) return { data: {}, body: source.trim() };

  const data: Record<string, string> = {};

  for (const line of match[1].split(/\r?\n/)) {
    const index = line.indexOf(":");

    if (index <= 0) continue;

    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();

    if (
      value.length >= 2 &&
      (value[0] === '"' || value[0] === "'") &&
      value.at(-1) === value[0]
    ) {
      value = value.slice(1, -1);
    }

    data[key] = value;
  }

  return { data, body: source.slice(match[0].length).trim() };
}

/** "2026-1-8" or "2026-01-08" → "2026-01-08"; undefined when not a Y-M-D date */
export function normalizeDate(value: string | undefined): string | undefined {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value?.trim() ?? "");

  if (!match) return undefined;

  const [, y, m, d] = match;

  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}
