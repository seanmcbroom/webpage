import { randomBytes, scrypt, timingSafeEqual } from "crypto";

/*
 * Password hashes look like `scrypt:<N>:<r>:<p>:<salt>:<hash>` (base64url salt/hash).
 * ':' instead of the usual '$' so the value can sit in a docker-compose file or .env
 * without escaping.
 */
const PREFIX = "scrypt";
const KEY_LENGTH = 64;
const DEFAULT_PARAMS = { N: 2 ** 15, r: 8, p: 1 };

function derive(
  password: string,
  salt: Buffer,
  params: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      KEY_LENGTH,
      // scrypt needs ~128 * N * r bytes; leave headroom over Node's 32 MiB default
      { ...params, maxmem: 256 * params.N * params.r },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });
}

export async function hashPassword(
  password: string,
  params = DEFAULT_PARAMS,
): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, params);

  return [
    PREFIX,
    params.N,
    params.r,
    params.p,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join(":");
}

export function isPasswordHash(value: string): boolean {
  return /^scrypt:\d+:\d+:\d+:[\w-]+:[\w-]+$/.test(value);
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  if (!isPasswordHash(stored)) return false;

  const [, N, r, p, salt, hash] = stored.split(":");
  const expected = Buffer.from(hash, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
