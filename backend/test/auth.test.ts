import { afterEach, describe, expect, it } from "vitest";

import { hashPassword, verifyPassword } from "../src/auth/password.js";
import {
  createSessionToken,
  readCookie,
  verifySessionToken,
} from "../src/auth/session.js";
import { LoginThrottle } from "../src/auth/throttle.js";
import type { TestServer } from "./helpers.js";
import { json, PASSWORD, SECRET, startServer } from "./helpers.js";

let server: TestServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe("password hashing", () => {
  it("verifies the right password only", async () => {
    const hash = await hashPassword("hunter2hunter2", { N: 1024, r: 8, p: 1 });

    expect(hash).toMatch(/^scrypt:1024:8:1:/);
    expect(hash).not.toContain("$");
    expect(await verifyPassword("hunter2hunter2", hash)).toBe(true);
    expect(await verifyPassword("hunter2hunter3", hash)).toBe(false);
    expect(await verifyPassword("hunter2hunter2", "not-a-hash")).toBe(false);
  });
});

describe("session tokens", () => {
  it("accepts valid tokens and rejects tampered, foreign, or expired ones", () => {
    const now = Date.now();
    const token = createSessionToken(SECRET, now);

    expect(verifySessionToken(token, SECRET, now)).toBe(true);
    expect(verifySessionToken(token, "another-secret".repeat(4), now)).toBe(
      false,
    );
    expect(verifySessionToken(`${token}x`, SECRET, now)).toBe(false);
    expect(verifySessionToken(token.replace(/^./, "A"), SECRET, now)).toBe(
      false,
    );
    expect(
      verifySessionToken(token, SECRET, now + 31 * 24 * 60 * 60 * 1000),
    ).toBe(false);
    expect(verifySessionToken(undefined, SECRET)).toBe(false);
  });

  it("reads one cookie from a Cookie header", () => {
    expect(readCookie("a=1; session=abc.def; b=2", "session")).toBe("abc.def");
    expect(readCookie("a=1", "session")).toBeUndefined();
  });
});

describe("login throttle", () => {
  it("locks out after repeated failures until the window passes", () => {
    const throttle = new LoginThrottle(3, 1000);

    for (let i = 0; i < 3; i++) throttle.fail("ip", 0);

    expect(throttle.retryAfter("ip", 10)).toBe(990);
    expect(throttle.retryAfter("other", 10)).toBe(0);
    expect(throttle.retryAfter("ip", 1000)).toBe(0);
  });
});

describe("auth API", () => {
  const login = (password: string) =>
    server!.request("/api/auth/login", json("POST", { password }));

  it("logs in with the right password and sets a strict, httpOnly cookie", async () => {
    server = await startServer();

    expect(await (await server.request("/api/auth/me")).json()).toEqual({
      enabled: true,
      admin: false,
    });
    expect((await login("wrong password")).status).toBe(401);

    const res = await login(PASSWORD);
    const cookie = res.headers.getSetCookie()[0];

    expect(res.status).toBe(200);
    expect(cookie).toMatch(/^session=[\w-]+\.[\w-]+;/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    // http:// public URL in tests, so no Secure flag
    expect(cookie).not.toContain("Secure");

    const me = await server.request("/api/auth/me", {
      headers: { Cookie: cookie.split(";")[0] },
    });

    expect(await me.json()).toEqual({ enabled: true, admin: true });
  });

  it("marks the cookie Secure when the site is served over https", async () => {
    server = await startServer({ publicUrl: new URL("https://example.com") });

    const res = await login(PASSWORD);

    expect(res.headers.getSetCookie()[0]).toContain("Secure");
  });

  it("locks login after 5 failures, even for the right password", async () => {
    server = await startServer();

    for (let i = 0; i < 5; i++) {
      expect((await login("wrong password")).status).toBe(401);
    }

    const locked = await login(PASSWORD);

    expect(locked.status).toBe(429);
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("logs out by clearing the cookie", async () => {
    server = await startServer();

    const res = await server.request("/api/auth/logout", { method: "POST" });

    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie()[0]).toMatch(/^session=;.*Max-Age=0/);
  });

  it("rejects a forged cookie", async () => {
    server = await startServer();

    const forged = createSessionToken("not-the-server-secret".repeat(3));
    const res = await server.request("/api/admin/posts", {
      headers: { Cookie: `session=${forged}` },
    });

    expect(res.status).toBe(401);
  });

  it("refuses state-changing requests from another origin or without one", async () => {
    server = await startServer();

    const cookie = await server.login();
    const body = json("DELETE", {}, cookie);

    const foreign = await fetch(`${server.base}/api/admin/posts/x`, {
      ...body,
      headers: { ...body.headers, Origin: "https://evil.example" },
    });
    const missing = await fetch(`${server.base}/api/admin/posts/x`, body);

    expect(foreign.status).toBe(403);
    expect(missing.status).toBe(403);
    // Reads don't need an Origin
    expect((await fetch(`${server.base}/api/posts`)).status).toBe(200);
  });

  it("disables the editor when it isn't configured", async () => {
    server = await startServer({
      adminPasswordHash: undefined,
      sessionSecret: undefined,
    });

    expect(await (await server.request("/api/auth/me")).json()).toEqual({
      enabled: false,
      admin: false,
    });
    expect((await login(PASSWORD)).status).toBe(503);
    expect((await server.request("/api/admin/posts")).status).toBe(503);
  });

  it("treats a too-short session secret as not configured", async () => {
    server = await startServer({ sessionSecret: "short" });

    expect((await login(PASSWORD)).status).toBe(503);
  });
});
