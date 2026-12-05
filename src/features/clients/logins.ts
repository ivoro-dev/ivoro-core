import "server-only";
import { randomInt } from "node:crypto";
import { hashPasscode } from "@/features/portal/auth";
import { oneAtATime } from "@/features/portal/lockout";
import { supabaseLoginStore, type LoginStore } from "./store";

// Creating, resetting and turning off portal logins. Rules: ../client_portal/docs/PLAN.md "Login".

// No 0/O or 1/l/I: the passcode may be typed by hand.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LENGTH = 16;
const USERNAME = /^[a-z0-9._-]{1,64}$/;

export const generatePasscode = () =>
  Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export type Refused = { error: string };
export type Issued = { username: string; passcode: string };

const notFound = { error: "Login not found." };

export async function createLogin(
  clientId: string,
  input: { username: string; displayName: string; email: string },
  store: LoginStore = supabaseLoginStore,
): Promise<Issued | Refused> {
  const username = input.username.trim().toLowerCase();
  if (!USERNAME.test(username)) {
    return { error: "Username: use up to 64 letters, digits, dots, dashes or underscores. No spaces." };
  }
  const displayName = input.displayName.trim();
  if (!displayName) return { error: "Display name is required." };

  // One at a time per client: the database does not limit a client to one login.
  return oneAtATime(`client:${clientId}`, async () => {
    const client = await store.findClient(clientId);
    if (!client) return { error: "Client not found." };
    if (client.archived) return { error: "This client is archived, so it cannot have a login." };
    if (await store.countLogins(clientId)) return { error: "This client already has a login." };

    const passcode = generatePasscode();
    const added = await store.insertLogin({
      client_id: clientId,
      username,
      display_name: displayName,
      email: input.email.trim().toLowerCase() || null,
      passcode_hash: await hashPasscode(passcode),
    });
    if (added === "taken") return { error: `The username "${username}" is taken.` };
    return { username, passcode };
  });
}

/** A new passcode. The old one stops working, every session ends and any lock is cleared. */
export async function resetPasscode(
  clientId: string,
  userId: string,
  store: LoginStore = supabaseLoginStore,
  now = new Date(),
): Promise<{ passcode: string } | Refused> {
  if (!(await store.hasLogin(clientId, userId))) return notFound;
  const passcode = generatePasscode();
  const passcodeHash = await hashPasscode(passcode);
  // Before: if saving then fails, no session is left open. After: catches a login that was running on the old passcode.
  await store.revokeSessions(userId, now);
  await store.updateLogin(userId, {
    passcode_hash: passcodeHash,
    must_change_passcode: true,
    failed_attempts: 0,
    locked_until: null,
  });
  await store.revokeSessions(userId, now);
  return { passcode };
}

export async function setLoginDisabled(
  clientId: string,
  userId: string,
  disabled: boolean,
  store: LoginStore = supabaseLoginStore,
  now = new Date(),
): Promise<Partial<Refused>> {
  if (!(await store.hasLogin(clientId, userId))) return notFound;
  if (disabled) {
    // Disable first: from here no new session can be used, then the open ones are ended.
    await store.updateLogin(userId, { disabled_at: now.toISOString() });
    await store.revokeSessions(userId, now);
  } else {
    // First end anything created while disabling, so enabling cannot bring a session back.
    await store.revokeSessions(userId, now);
    await store.updateLogin(userId, { disabled_at: null, failed_attempts: 0, locked_until: null });
  }
  return {};
}
