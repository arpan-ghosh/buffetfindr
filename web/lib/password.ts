import { randomBytes, scrypt, timingSafeEqual } from "crypto";

// Stored form: scrypt:<N>:<r>:<p>:<salt>:<hash>, salt and hash in base64url. No "$", which
// .env files would treat as a variable.
const N = 32768, R = 8, P = 1, KEY_BYTES = 32;
const HASH_RE = /^scrypt:(\d{4,7}):(\d{1,2}):(\d{1,2}):([A-Za-z0-9_-]{16,}):([A-Za-z0-9_-]{43})$/;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_BYTES, { N: n, r, p, maxmem: 256 * n * r },
      (err, key) => (err ? reject(err) : resolve(key))));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join(":");
}

export const isPasswordHash = (value: string) => HASH_RE.test(value);

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const m = HASH_RE.exec(stored);
  if (!m) return false;
  const key = await derive(password, Buffer.from(m[4], "base64url"), Number(m[1]), Number(m[2]), Number(m[3]));
  const expected = Buffer.from(m[5], "base64url");
  return key.length === expected.length && timingSafeEqual(key, expected);
}
