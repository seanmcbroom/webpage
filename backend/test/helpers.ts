import fs from "fs";
import type { Server } from "http";
import type { AddressInfo } from "net";
import os from "os";
import path from "path";

import { createApp } from "../src/app.js";
import { hashPassword } from "../src/auth/password.js";
import { LoginThrottle } from "../src/auth/throttle.js";
import type { Config } from "../src/config.js";
import { loadConfig } from "../src/config.js";
import type { Database } from "../src/db.js";
import { openDatabase } from "../src/db.js";

export const PASSWORD = "correct horse battery staple";
export const SECRET = "test-secret-".padEnd(48, "x");

let hash: Promise<string> | undefined;

/** Cheap scrypt parameters keep the suite fast; production uses N=2^15 */
export function passwordHash(): Promise<string> {
  hash ??= hashPassword(PASSWORD, { N: 1024, r: 8, p: 1 });

  return hash;
}

export function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "webpage-test-"));
}

export interface TestServer {
  base: string;
  config: Config;
  db: Database;
  dataDir: string;
  /** fetch with a same-origin Origin header (like a browser on this site would send) */
  request: (path: string, init?: RequestInit) => Promise<Response>;
  /** Log in and return the session cookie ("session=...") */
  login: () => Promise<string>;
  close: () => Promise<void>;
}

export async function startServer(
  overrides: Partial<Config> = {},
): Promise<TestServer> {
  const dataDir = tempDir();
  const config: Config = {
    ...loadConfig({ NODE_ENV: "test" }),
    dataDir,
    frontendDir: path.join(dataDir, "no-frontend"),
    seedDir: path.join(dataDir, "no-seed"),
    adminPasswordHash: await passwordHash(),
    sessionSecret: SECRET,
    ...overrides,
  };
  const db = openDatabase(":memory:");
  const app = createApp({ config, db, throttle: new LoginThrottle() });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const request = (p: string, init: RequestInit = {}) =>
    fetch(base + p, {
      ...init,
      headers: { Origin: base, ...(init.headers as Record<string, string>) },
    });

  return {
    base,
    config,
    db,
    dataDir,
    request,
    login: async () => {
      const res = await request("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: PASSWORD }),
      });

      if (res.status !== 200) throw new Error(`login failed: ${res.status}`);

      return res.headers.getSetCookie()[0].split(";")[0];
    },
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/** JSON body helper for admin writes */
export function json(
  method: string,
  body: unknown,
  cookie?: string,
): RequestInit {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  };
}
