import "server-only";
import { createSessionToken, hashPasscode, hashToken, verifyPasscode } from "./auth";
import { portalError } from "./errors";
import { oneAtATime, takeAttempt, WINDOW_MS } from "./lockout";
import { supabaseStore, type AuthEvent, type PortalStore } from "./store";

// Login. Rules: ../client_portal/docs/PORTAL-API.md "Auth".

export const MAX_PASSCODE = 200;
const MAX_TRIES_PER_IP = 20;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export const lockedError = (retryAt: string) =>
  portalError(423, "locked", "Too many wrong tries. Please wait 15 minutes and try again.", { retryAt });

// Checked when there is no account, so an unknown username takes as long to refuse as a wrong passcode.
let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPasscode(createSessionToken()));

export async function login(
  input: { username: string; passcode: string },
  ip: string,
  store: PortalStore = supabaseStore,
  now = new Date(),
): Promise<Response> {
  const username = input.username.trim().toLowerCase();
  const { passcode } = input;
  if (!username) return portalError(400, "bad_request", "Enter your username and passcode.");

  // One at a time per IP: each try is logged before the next one is counted.
  return oneAtATime(`ip:${ip}`, async () => {
    // Not logged, so the window drains even if the caller keeps trying.
    if ((await store.countTries(ip, new Date(now.getTime() - WINDOW_MS))) >= MAX_TRIES_PER_IP) {
      return portalError(429, "rate_limited", "Too many login tries. Please wait a few minutes.");
    }

    return oneAtATime(`user:${username}`, async () => {
      const found = await store.findUserByUsername(username);
      const log = (type: AuthEvent["type"], reason?: AuthEvent["meta"]["reason"]) =>
        store.logEvent({
          type,
          portal_user_id: found?.id ?? null,
          client_id: found?.client_id ?? null,
          meta: { username, ip, at: now.toISOString(), ...(reason && { reason }) },
        });

      const attempt = await takeAttempt(store, username, found, now);
      if (attempt.locked) {
        await log("login_failed", "locked");
        return lockedError(attempt.retryAt);
      }

      const { user } = attempt;
      const matches = await verifyPasscode(passcode.slice(0, MAX_PASSCODE), user?.passcode_hash ?? (await dummyHash()));
      if (!user || !matches || passcode.length > MAX_PASSCODE) {
        await log("login_failed", "wrong");
        return portalError(401, "wrong_details", "Username or passcode is wrong.");
      }

      await store.clearAttempts(user.id);
      if (user.disabled) {
        await log("login_failed", "disabled");
        return portalError(401, "disabled", "This login is turned off. Message us if you need it back.");
      }

      const token = createSessionToken();
      const expiresAt = new Date(now.getTime() + SESSION_MS);
      await store.createSession(user.id, hashToken(token), expiresAt);
      await store.recordLogin(user.id, now);
      await log("login");
      return Response.json({ token, expiresAt: expiresAt.toISOString(), mustChangePasscode: user.must_change_passcode });
    });
  });
}
