import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

// Passcodes and session tokens for the client portal (../client_portal/docs/PLAN.md "Login").

const derive = promisify(scrypt) as (passcode: string, salt: Buffer, length: number) => Promise<Buffer>;
const KEY_BYTES = 64;

/** Stored as "scrypt$<salt>$<key>". */
export async function hashPasscode(passcode: string) {
  const salt = randomBytes(16);
  const key = await derive(passcode, salt, KEY_BYTES);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPasscode(passcode: string, stored: string) {
  const [scheme, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  if (expected.length !== KEY_BYTES) return false;
  return timingSafeEqual(await derive(passcode, Buffer.from(salt, "base64url"), KEY_BYTES), expected);
}

/** Given to the portal once. Only hashToken() of it is stored. */
export function createSessionToken() {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
