import { describe, expect, it } from "vitest";

import { formatDate, parseDate, sameDay } from "./dates";

describe("dates", () => {
  it("reads date-only values as a local calendar day", () => {
    const d = parseDate("2026-01-18")!;

    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 0, 18]);
  });

  it("returns undefined for missing or invalid values", () => {
    expect(parseDate(null)).toBeUndefined();
    expect(parseDate("not a date")).toBeUndefined();
    expect(formatDate("nope", "en")).toBe("");
  });

  it("formats in the given locale", () => {
    expect(formatDate("2026-01-18", "en")).toBe("Jan 18, 2026");
    expect(formatDate("2026-01-18", "ja")).toBe("2026/01/18");
  });

  it("compares calendar days", () => {
    expect(sameDay("2026-02-09", "2026-02-09")).toBe(true);
    expect(sameDay("2026-02-09", "2026-02-10")).toBe(false);
    expect(sameDay(null, "2026-02-10")).toBe(false);
  });
});
