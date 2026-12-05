import type { AuthEvent, LoginUser, PortalStore } from "./store";

// In-memory PortalStore for tests. Reads return copies, so a stale read behaves as it would against a database.

export function user(change: Partial<LoginUser> = {}): LoginUser {
  return {
    id: "u1",
    client_id: "c1",
    username: "sam",
    passcode_hash: "",
    must_change_passcode: true,
    failed_attempts: 0,
    locked_until: null,
    disabled: false,
    ...change,
  };
}

type FakeSession = { id: string; userId: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null };

export function fakeStore(users: LoginUser[] = []) {
  const sessions: FakeSession[] = [];
  const events: (AuthEvent & { at: Date })[] = [];
  const row = (id: string) => users.find((u) => u.id === id)!;
  // The database writes a timestamp back with an offset, not as the "Z" string it was given.
  const copy = (found: LoginUser | undefined) =>
    found ? { ...found, locked_until: found.locked_until?.replace("Z", "+00:00") ?? null } : null;

  const store = {
    users,
    sessions,
    events,
    /** The time given to logged events. */
    clock: new Date("2026-12-05T12:00:00Z"),

    async findUserByUsername(username: string) {
      return copy(users.find((u) => u.username === username));
    },
    async findUserById(id: string) {
      return copy(users.find((u) => u.id === id));
    },
    async countTries(ip: string, since: Date) {
      return events.filter((e) => e.type !== "passcode_changed" && e.meta.ip === ip && e.at >= since).length;
    },
    async unknownTries(username: string) {
      return events
        .filter((e) => !e.portal_user_id && e.meta.username === username && e.meta.reason === "wrong")
        .map((e) => (e.meta.at ? new Date(e.meta.at) : e.at));
    },
    async claimAttempt(userId: string, expected: number, next: { failedAttempts: number; lockedUntil: string | null }) {
      const found = row(userId);
      if (found.failed_attempts !== expected) return false;
      found.failed_attempts = next.failedAttempts;
      found.locked_until = next.lockedUntil;
      return true;
    },
    async clearAttempts(userId: string) {
      Object.assign(row(userId), { failed_attempts: 0, locked_until: null });
    },
    async recordLogin() {},
    async createSession(userId: string, tokenHash: string, expiresAt: Date) {
      sessions.push({ id: `s${sessions.length + 1}`, userId, tokenHash, expiresAt, revokedAt: null });
    },
    async revokeSession(sessionId: string, now: Date) {
      for (const s of sessions) if (s.id === sessionId) s.revokedAt ??= now;
    },
    async revokeOtherSessions(userId: string, keepSessionId: string, now: Date) {
      for (const s of sessions) if (s.userId === userId && s.id !== keepSessionId) s.revokedAt ??= now;
    },
    async setPasscode(userId: string, passcodeHash: string) {
      Object.assign(row(userId), {
        passcode_hash: passcodeHash,
        must_change_passcode: false,
        failed_attempts: 0,
        locked_until: null,
      });
    },
    async logEvent(event: AuthEvent) {
      events.push({ ...event, at: store.clock });
    },
  } satisfies PortalStore & Record<string, unknown>;

  return store;
}
