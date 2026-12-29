import fs from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { TestServer } from "./helpers.js";
import { startServer, tempDir } from "./helpers.js";

let server: TestServer;
let frontendDir: string;

beforeAll(async () => {
  frontendDir = tempDir();
  fs.mkdirSync(path.join(frontendDir, "assets"));
  fs.writeFileSync(
    path.join(frontendDir, "index.html"),
    "<!doctype html><title>SPA</title>",
  );
  fs.writeFileSync(
    path.join(frontendDir, "assets", "index-abc123.js"),
    "console.log(1)",
  );
  fs.writeFileSync(path.join(frontendDir, "robots.txt"), "User-agent: *");
  server = await startServer({ frontendDir });
});

afterAll(async () => {
  await server.close();
  fs.rmSync(frontendDir, { recursive: true, force: true });
});

describe("serving the SPA", () => {
  it("serves index.html for client routes, always revalidated", async () => {
    for (const route of ["/", "/blog", "/posts/some-post"]) {
      const res = await fetch(server.base + route);

      expect(res.status).toBe(200);
      expect(await res.text()).toContain("<title>SPA</title>");
      expect(res.headers.get("cache-control")).toBe("no-cache");
      expect(res.headers.get("content-security-policy")).toContain(
        "default-src 'self'",
      );
    }
  });

  it("asks search engines not to index the editor", async () => {
    for (const route of ["/admin", "/admin/posts/new"]) {
      const res = await fetch(server.base + route);

      expect(res.status).toBe(200);
      expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    }

    for (const route of ["/", "/administrator", "/posts/admin"]) {
      const res = await fetch(server.base + route);

      expect(res.headers.get("x-robots-tag")).toBeNull();
    }
  });

  it("caches hashed assets forever", async () => {
    const res = await fetch(`${server.base}/assets/index-abc123.js`);

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("404s for missing files instead of returning the SPA", async () => {
    expect((await fetch(`${server.base}/assets/gone-123.js`)).status).toBe(404);
    expect((await fetch(`${server.base}/missing.png`)).status).toBe(404);
  });

  it("serves other build files with a short cache", async () => {
    const res = await fetch(`${server.base}/robots.txt`);

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("does not advertise Express", async () => {
    expect((await fetch(server.base)).headers.get("x-powered-by")).toBeNull();
  });
});
