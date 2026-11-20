import { describe, expect, it } from "vitest";

import { isValidSlug, slugify } from "./slug";

describe("slugify", () => {
  it("lowercases and joins words with single dashes", () => {
    expect(slugify("How to Generate Japanese Subtitles")).toBe(
      "how-to-generate-japanese-subtitles"
    );
    expect(slugify("  Hello,   World!!  ")).toBe("hello-world");
  });

  it("drops accents and apostrophes", () => {
    expect(slugify("Café crème")).toBe("cafe-creme");
    expect(slugify("Don't Panic")).toBe("dont-panic");
    expect(slugify("It’s fine")).toBe("its-fine");
  });

  it("gives nothing for text without latin letters or digits", () => {
    expect(slugify("携帯を買う")).toBe("");
    expect(slugify("携帯 2026")).toBe("2026");
  });

  it("cuts long titles without leaving a dash at the end", () => {
    const slug = slugify("word ".repeat(40), 22);

    expect(slug).toBe("word-word-word-word");
    expect(isValidSlug(slug)).toBe(true);
  });

  it("always produces a valid slug (or nothing)", () => {
    for (const title of ["--a--b--", "a_b", "Ünïcödé 1/2", "x".repeat(200)]) {
      const slug = slugify(title);

      expect(slug === "" || isValidSlug(slug)).toBe(true);
    }
  });
});

describe("isValidSlug", () => {
  it("matches the backend's rule", () => {
    expect(isValidSlug("purchasing-keitai")).toBe(true);
    expect(isValidSlug("a1")).toBe(true);
    expect(isValidSlug("")).toBe(false);
    expect(isValidSlug("Upper")).toBe(false);
    expect(isValidSlug("double--dash")).toBe(false);
    expect(isValidSlug("-edge")).toBe(false);
    expect(isValidSlug("x".repeat(101))).toBe(false);
  });
});
