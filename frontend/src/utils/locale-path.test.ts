import { describe, expect, it } from "vitest";

import { localizePath, parsePath } from "./locale-path";

describe("parsePath", () => {
  it("reads the language from the prefix", () => {
    expect(parsePath("/about")).toEqual({ locale: "en", base: "/about" });
    expect(parsePath("/jp/about")).toEqual({ locale: "ja", base: "/about" });
    expect(parsePath("/jp/")).toEqual({ locale: "ja", base: "/" });
    expect(parsePath("/jp")).toEqual({ locale: "ja", base: "/" });
  });

  it("only matches the whole segment", () => {
    expect(parsePath("/jpeg")).toEqual({ locale: "en", base: "/jpeg" });
  });
});

describe("localizePath", () => {
  it("switches a path between languages", () => {
    expect(localizePath("/", "ja")).toBe("/jp/");
    expect(localizePath("/posts/a", "ja")).toBe("/jp/posts/a");
    expect(localizePath("/jp/posts/a", "ja")).toBe("/jp/posts/a");
    expect(localizePath("/jp/posts/a", "en")).toBe("/posts/a");
    expect(localizePath("/jp", "en")).toBe("/");
  });
});
