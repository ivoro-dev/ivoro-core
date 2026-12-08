import "server-only";
import { hashPasscode, verifyPasscode } from "./auth";
import { portalError } from "./errors";
import type { PortalSession } from "./guard";
import { oneAtATime, takeAttempt } from "./lockout";
import { lockedError, MAX_PASSCODE } from "./login";
import { supabaseStore, type PortalStore } from "./store";

// What a logged-in portal user can do with their own login. The route has already checked the session.

const MIN_PASSCODE = 10;

const done = () => new Response(null, { status: 204 });

export function me({ user, client }: PortalSession) {
  return Response.json({
    user: { displayName: user.displayName, username: user.username, mustChangePasscode: user.mustChangePasscode },
    client: { name: client.name, company: client.company, isDemo: client.isDemo },
  });
}

export async function logout(session: PortalSession, store: PortalStore = supabaseStore, now = new Date()) {
  await store.revokeSession(session.sessionId, now);
  return done();
}

export async function changePasscode(
  session: PortalSession,
  { current, next }: { current: string; next: string },
  store: PortalStore = supabaseStore,
  now = new Date(),
): Promise<Response> {
  if (next.length < MIN_PASSCODE || next.length > MAX_PASSCODE) {
    return portalError(400, "weak_passcode", `Use a passcode of ${MIN_PASSCODE} to ${MAX_PASSCODE} characters.`);
  }
  const { username } = session.user;

  return oneAtATime(`user:${username}`, async () => {
    const found = await store.findUserById(session.user.id);
    if (!found) return portalError(401, "no_session", "Please log in again.");

    // The same count as login, so a stolen session cannot be used to guess the passcode.
    const attempt = await takeAttempt(store, username, found, now);
    if (attempt.locked) return lockedError(attempt.retryAt);

    const event = { portal_user_id: found.id, client_id: found.client_id };
    const matches = await verifyPasscode(current.slice(0, MAX_PASSCODE), found.passcode_hash);
    if (!matches || current.length > MAX_PASSCODE) {
      // No ip, so this does not count toward the login limit.
      await store.logEvent({ ...event, type: "login_failed", meta: { username, reason: "wrong_current" } });
      return portalError(401, "wrong_details", "Your current passcode is wrong.");
    }
    if (next === current) {
      await store.clearAttempts(found.id);
      return portalError(400, "weak_passcode", "Choose a passcode different from the current one.");
    }

    // Revoke first: if saving then fails, the old passcode stays and no other session is left open.
    await store.revokeOtherSessions(found.id, session.sessionId, now);
    await store.setPasscode(found.id, await hashPasscode(next));
    await store.logEvent({ ...event, type: "passcode_changed", meta: { username } });
    return done();
  });
}
