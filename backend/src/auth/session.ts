import { createHmac, timingSafeEqual } from "crypto";

/*
 * Stateless session token: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
 * There is a single admin, so the payload only carries an expiry. Rotating
 * SESSION_SECRET signs everyone out.
 */
export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

interface SessionPayload {
  /** Expiry, seconds since the epoch */
  exp: number;
}

function sign(data: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

export function createSessionToken(
  secret: string,
  now = Date.now(),
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS,
): string {
  const payload: SessionPayload = {
    exp: Math.floor(now / 1000) + maxAgeSeconds,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");

  return `${data}.${sign(data, secret).toString("base64url")}`;
}

export function verifySessionToken(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): boolean {
  if (!token) return false;

  const [data, signature, ...rest] = token.split(".");

  if (!data || !signature || rest.length > 0) return false;

  const expected = sign(data, secret);
  const actual = Buffer.from(signature, "base64url");

  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8"),
    ) as SessionPayload;

    return typeof payload.exp === "number" && payload.exp * 1000 > now;
  } catch {
    return false;
  }
}

/** Minimal Cookie header parser (no dependency needed for one cookie) */
export function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  if (!header) return undefined;

  for (const part of header.split(";")) {
    const index = part.indexOf("=");

    if (index !== -1 && part.slice(0, index).trim() === name) {
      return decodeURIComponent(part.slice(index + 1).trim());
    }
  }

  return undefined;
}

export function sessionCookie(
  token: string,
  secure: boolean,
  maxAgeSeconds = SESSION_MAX_AGE_SECONDS,
): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function clearedSessionCookie(secure: boolean): string {
  return sessionCookie("", secure, 0);
}
