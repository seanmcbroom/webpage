import fs from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { detectImageType, MAX_UPLOAD_BYTES } from "../src/uploads/storage.js";
import type { TestServer } from "./helpers.js";
import { startServer } from "./helpers.js";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);

let server: TestServer;
let cookie: string;

const upload = (body: Buffer | string, contentType = "image/png") =>
  server.request("/api/admin/uploads", {
    method: "POST",
    headers: { "Content-Type": contentType, Cookie: cookie },
    body,
  });

beforeEach(async () => {
  server = await startServer();
  cookie = await server.login();
});

afterEach(() => server.close());

describe("image type detection", () => {
  it.each([
    ["png", PNG],
    ["jpg", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])],
    ["gif", Buffer.from("GIF89a....")],
    ["webp", Buffer.from("RIFF\x00\x00\x00\x00WEBPVP8 ", "latin1")],
    ["avif", Buffer.from("\x00\x00\x00\x1cftypavif\x00\x00", "latin1")],
  ])("detects %s", (type, data) => {
    expect(detectImageType(data)).toBe(type);
  });

  it.each([
    ["svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ["html", Buffer.from("<html><script>alert(1)</script></html>")],
    ["empty", Buffer.alloc(0)],
  ])("rejects %s", (_name, data) => {
    expect(detectImageType(data)).toBeUndefined();
  });
});

describe("uploads API", () => {
  it("stores an image under a content hash and serves it immutably", async () => {
    const res = await upload(PNG);
    const { url } = (await res.json()) as { url: string };

    expect(res.status).toBe(201);
    expect(url).toMatch(/^\/uploads\/[0-9a-f]{20}\.png$/);
    expect(
      fs.existsSync(path.join(server.dataDir, "uploads", path.basename(url))),
    ).toBe(true);

    const image = await fetch(server.base + url);

    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("cache-control")).toContain("immutable");
    expect(image.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await image.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("gives identical uploads the same URL", async () => {
    const a = (await (await upload(PNG)).json()) as { url: string };
    const b = (await (
      await upload(PNG, "application/octet-stream")
    ).json()) as {
      url: string;
    };

    expect(a.url).toBe(b.url);
  });

  it("rejects non-images regardless of the claimed content type", async () => {
    const res = await upload("<svg onload=alert(1)></svg>", "image/svg+xml");

    expect(res.status).toBe(415);
    expect(fs.existsSync(path.join(server.dataDir, "uploads"))).toBe(false);
  });

  it("rejects files over the size limit", async () => {
    const res = await upload(Buffer.alloc(MAX_UPLOAD_BYTES + 1));

    expect(res.status).toBe(413);
  });

  it("requires a session", async () => {
    const res = await server.request("/api/admin/uploads", {
      method: "POST",
      body: PNG,
    });

    expect(res.status).toBe(401);
  });

  it("404s for missing uploads", async () => {
    expect((await fetch(`${server.base}/uploads/missing.png`)).status).toBe(
      404,
    );
  });
});
