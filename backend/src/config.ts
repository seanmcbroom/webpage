import path from "path";
import { fileURLToPath } from "url";

// src/ in dev (tsx), dist/ when built; both sit directly under backend/
const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export interface Config {
  production: boolean;
  port: number;
  /** Public origin of the site, e.g. https://seanmcbroom.com (canonical URLs, Secure cookies) */
  publicUrl: URL;
  /** Holds site.db and uploads/. Must be a persistent volume in production. */
  dataDir: string;
  /** Built SPA (Vite output); not served when the directory doesn't exist */
  frontendDir: string;
  /** Markdown posts imported into an empty database on first start */
  seedDir: string;
  /** `scrypt:...` hash from `npm run hash-password`; admin is disabled when unset */
  adminPasswordHash?: string;
  /** HMAC key for session cookies; admin is disabled when unset or shorter than 32 chars */
  sessionSecret?: string;
  /** Express "trust proxy" setting, for correct client IPs behind a reverse proxy */
  trustProxy: boolean | number | string;
}

export const MIN_SESSION_SECRET_LENGTH = 32;

function parseTrustProxy(value: string | undefined): Config["trustProxy"] {
  if (value === undefined || value === "" || value === "false") return false;

  if (value === "true") return true;

  return /^\d+$/.test(value) ? Number(value) : value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === "production";

  return {
    production,
    port: Number(env.PORT ?? 4882),
    publicUrl: new URL(
      env.PUBLIC_URL ??
        (production ? "https://seanmcbroom.com" : "http://localhost:5173"),
    ),
    dataDir: path.resolve(env.DATA_DIR ?? path.join(packageDir, "data")),
    frontendDir: path.resolve(
      env.FRONTEND_DIR ?? path.join(packageDir, "dist", "frontend-build"),
    ),
    seedDir: path.resolve(env.SEED_DIR ?? path.join(packageDir, "seed")),
    adminPasswordHash: env.ADMIN_PASSWORD_HASH || undefined,
    sessionSecret: env.SESSION_SECRET || undefined,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
  };
}

/** Whether the admin (editor) API can be used with this configuration */
export function adminEnabled(config: Config): boolean {
  return Boolean(
    config.adminPasswordHash &&
    config.sessionSecret &&
    config.sessionSecret.length >= MIN_SESSION_SECRET_LENGTH,
  );
}
