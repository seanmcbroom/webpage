/**
 * Parse an API date. Date-only strings ("2026-01-18") are read as that calendar day in
 * the viewer's time zone. `new Date("2026-01-18")` would read them as UTC midnight,
 * which shows as the previous day across the Americas.
 */
export function parseDate(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3])
      )
    : new Date(value);

  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function formatDate(
  value: string | null | undefined,
  locale: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }
): string {
  const date = parseDate(value);

  return date ? new Intl.DateTimeFormat(locale, options).format(date) : "";
}

/** True when both values fall on the same calendar day (in the viewer's time zone) */
export function sameDay(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const x = parseDate(a);
  const y = parseDate(b);

  return Boolean(x && y && x.toDateString() === y.toDateString());
}

/** Today's date as YYYY-MM-DD in the viewer's time zone */
export function today(): string {
  const d = new Date();

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}
