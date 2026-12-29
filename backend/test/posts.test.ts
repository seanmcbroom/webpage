import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type {
  PostDocument,
  PostSummary,
  PostView,
} from "../src/posts/types.js";
import type { TestServer } from "./helpers.js";
import { json, startServer } from "./helpers.js";

let server: TestServer;
let cookie: string;

const post = (overrides: Record<string, unknown> = {}) => ({
  slug: "hello-world",
  cover: null,
  publishedAt: "2026-01-18",
  translations: {
    en: { title: "Hello: a post", description: "First", body: "# Hi" },
    ja: { title: "こんにちは", description: "", body: "# やあ" },
  },
  ...overrides,
});

beforeEach(async () => {
  server = await startServer();
  cookie = await server.login();
});

afterEach(() => server.close());

describe("public posts API", () => {
  it("lists published posts only, newest first, in the requested locale", async () => {
    await server.request("/api/admin/posts", json("POST", post(), cookie));
    await server.request(
      "/api/admin/posts",
      json("POST", post({ slug: "newer", publishedAt: "2026-03-01" }), cookie),
    );
    await server.request(
      "/api/admin/posts",
      json("POST", post({ slug: "draft", publishedAt: null }), cookie),
    );

    const res = await server.request("/api/posts?locale=ja");
    const list = (await res.json()) as PostSummary[];

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(list.map((p) => p.slug)).toEqual(["newer", "hello-world"]);
    expect(list[1]).toMatchObject({
      locale: "ja",
      locales: ["en", "ja"],
      title: "こんにちは",
      publishedAt: "2026-01-18",
    });
    expect(list[1]).not.toHaveProperty("body");
  });

  it("falls back to English when the locale is missing", async () => {
    await server.request("/api/admin/posts", json("POST", post(), cookie));

    const view = (await (
      await server.request("/api/posts/hello-world?locale=fr")
    ).json()) as PostView;

    expect(view).toMatchObject({
      locale: "en",
      title: "Hello: a post",
      body: "# Hi",
    });
  });

  it("hides drafts from the public but shows them to the admin", async () => {
    await server.request(
      "/api/admin/posts",
      json("POST", post({ publishedAt: null }), cookie),
    );

    expect((await server.request("/api/posts/hello-world")).status).toBe(404);
    expect(await (await server.request("/api/posts")).json()).toEqual([]);

    const admin = (await (
      await server.request("/api/admin/posts", { headers: { Cookie: cookie } })
    ).json()) as PostSummary[];

    expect(admin).toHaveLength(1);
    expect(admin[0].publishedAt).toBeNull();
  });

  it("hides private posts, and brings them back unchanged", async () => {
    const setPrivate = (value: unknown, slug = "hello-world") =>
      server.request(
        `/api/admin/posts/${slug}`,
        json("PATCH", { private: value }, cookie),
      );
    const publicStatus = async () =>
      (await server.request("/api/posts/hello-world")).status;

    const created = (await (
      await server.request("/api/admin/posts", json("POST", post(), cookie))
    ).json()) as PostDocument;

    expect(created.private).toBe(false);

    const hidden = (await (await setPrivate(true)).json()) as PostDocument;

    expect(hidden).toEqual({ ...created, private: true });
    expect(await publicStatus()).toBe(404);
    expect(await (await server.request("/api/posts")).json()).toEqual([]);

    // Saving an edit doesn't make it public
    await server.request(
      "/api/admin/posts/hello-world",
      json("PUT", post(), cookie),
    );
    expect(await publicStatus()).toBe(404);

    expect((await setPrivate(false)).status).toBe(200);
    expect(await publicStatus()).toBe(200);

    // Unpublishing clears it, so publishing again is public
    await setPrivate(true);
    await server.request(
      "/api/admin/posts/hello-world",
      json("PUT", post({ publishedAt: null }), cookie),
    );
    expect((await setPrivate(true)).status).toBe(404);
    await server.request(
      "/api/admin/posts/hello-world",
      json("PUT", post(), cookie),
    );
    expect(await publicStatus()).toBe(200);

    expect((await setPrivate("yes")).status).toBe(400);
    expect((await setPrivate(true, "missing")).status).toBe(404);
    expect(
      (
        await server.request(
          "/api/admin/posts/hello-world",
          json("PATCH", { private: true }),
        )
      ).status,
    ).toBe(401);
  });
});

describe("admin posts API", () => {
  it("requires a session", async () => {
    expect((await server.request("/api/admin/posts")).status).toBe(401);
    expect(
      (await server.request("/api/admin/posts", json("POST", post()))).status,
    ).toBe(401);
  });

  it("creates, reads, renames, and deletes a post", async () => {
    const created = await server.request(
      "/api/admin/posts",
      json("POST", post(), cookie),
    );
    const doc = (await created.json()) as PostDocument;

    expect(created.status).toBe(201);
    expect(doc.translations.ja.title).toBe("こんにちは");
    expect(doc.createdAt).toBe(doc.updatedAt);

    // Rename, drop the ja translation, unpublish
    const updated = await server.request(
      "/api/admin/posts/hello-world",
      json(
        "PUT",
        post({
          slug: "renamed",
          publishedAt: null,
          translations: {
            en: { title: "Renamed", description: "", body: "x" },
          },
        }),
        cookie,
      ),
    );
    const renamed = (await updated.json()) as PostDocument;

    expect(updated.status).toBe(200);
    expect(renamed).toMatchObject({ slug: "renamed", publishedAt: null });
    expect(Object.keys(renamed.translations)).toEqual(["en"]);
    expect(renamed.createdAt).toBe(doc.createdAt);

    expect(
      (
        await server.request("/api/admin/posts/hello-world", {
          headers: { Cookie: cookie },
        })
      ).status,
    ).toBe(404);

    const removed = await server.request("/api/admin/posts/renamed", {
      method: "DELETE",
      headers: { Cookie: cookie },
    });

    expect(removed.status).toBe(204);
    expect(
      (
        await server.request("/api/admin/posts/renamed", {
          headers: { Cookie: cookie },
        })
      ).status,
    ).toBe(404);
  });

  it("rejects duplicate slugs and renames onto an existing slug", async () => {
    await server.request("/api/admin/posts", json("POST", post(), cookie));
    await server.request(
      "/api/admin/posts",
      json("POST", post({ slug: "other" }), cookie),
    );

    expect(
      (await server.request("/api/admin/posts", json("POST", post(), cookie)))
        .status,
    ).toBe(409);
    expect(
      (
        await server.request(
          "/api/admin/posts/other",
          json("PUT", post(), cookie),
        )
      ).status,
    ).toBe(409);
  });

  it.each([
    ["bad slug", { slug: "Hello World" }],
    ["bad date", { publishedAt: "2026-02-30" }],
    ["no translations", { translations: {} }],
    ["missing title", { translations: { en: { title: " ", body: "" } } }],
    ["bad locale", { translations: { english: { title: "x" } } }],
    ["script cover", { cover: "javascript:alert(1)" }],
  ])("rejects invalid input: %s", async (_name, overrides) => {
    const res = await server.request(
      "/api/admin/posts",
      json("POST", post(overrides), cookie),
    );

    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toBeTruthy();
  });

  it("returns 404 when updating a missing post", async () => {
    expect(
      (
        await server.request(
          "/api/admin/posts/missing",
          json("PUT", post({ slug: "missing" }), cookie),
        )
      ).status,
    ).toBe(404);
  });

  it("answers unknown API routes and malformed JSON with JSON errors", async () => {
    const unknown = await server.request("/api/nope");

    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: "Not found" });

    const malformed = await server.request("/api/admin/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: "{not json",
    });

    expect(malformed.status).toBe(400);
  });
});
