import "server-only";
import type { AttemptState, LoginUser, PortalStore } from "./store";

// 5 wrong tries lock a username for 15 minutes. A try is counted before the passcode is checked, so guesses sent at
// the same time cannot get past the count; a right passcode then clears it.
// Unknown usernames follow the same rule, so a lock never shows which usernames exist.

export const MAX_ATTEMPTS = 5;
export const WINDOW_MS = 15 * 60 * 1000;

export type Locked = { locked: true; retryAt: string };

export function registerAttempt(state: AttemptState, now: Date): Locked | { locked: false; next: AttemptState } {
  if (state.lockedUntil && new Date(state.lockedUntil) > now) {
    // Rewritten in one format: the database's own would show that the account exists.
    return { locked: true, retryAt: new Date(state.lockedUntil).toISOString() };
  }
  // A lock that has run out starts the count again.
  const failedAttempts = (state.lockedUntil ? 0 : state.failedAttempts) + 1;
  const lockedUntil = failedAttempts >= MAX_ATTEMPTS ? new Date(now.getTime() + WINDOW_MS).toISOString() : null;
  return { locked: false, next: { failedAttempts, lockedUntil } };
}

/** The state an account's columns would hold after these wrong tries. */
export function replay(tries: Date[]): AttemptState {
  let state: AttemptState = { failedAttempts: 0, lockedUntil: null };
  for (const at of tries) {
    const result = registerAttempt(state, at);
    if (!result.locked) state = result.next;
  }
  return state;
}

/** Counts one try against the username. `user` is null when there is no such account. */
export async function takeAttempt(
  store: PortalStore,
  username: string,
  user: LoginUser | null,
  now: Date,
): Promise<Locked | { locked: false; user: LoginUser | null }> {
  if (!user) {
    const result = registerAttempt(replay(await store.unknownTries(username)), now);
    return result.locked ? result : { locked: false, user: null };
  }

  let current: LoginUser | null = user;
  for (let i = 0; current && i < 10; i++) {
    const result = registerAttempt(
      { failedAttempts: current.failed_attempts, lockedUntil: current.locked_until },
      now,
    );
    if (result.locked) return result;
    if (await store.claimAttempt(current.id, current.failed_attempts, result.next)) {
      return { locked: false, user: current };
    }
    current = await store.findUserById(current.id);
  }
  // Too much contention to count the try, so it does not happen.
  return { locked: true, retryAt: new Date(now.getTime() + 60_000).toISOString() };
}

const queues = new Map<string, Promise<unknown>>();

/**
 * Runs work for one key in turn, within this process. It keeps the per-IP count and the count for unknown usernames
 * exact (neither has a row to claim), so Core must run as a single instance for those two to hold under bursts.
 */
export function oneAtATime<T>(key: string, work: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(work);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key);
  });
  return run;
}
