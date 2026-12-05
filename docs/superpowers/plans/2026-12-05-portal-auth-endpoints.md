# Portal Auth Endpoints (M1.4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `POST /api/portal/auth/login`, `POST /api/portal/auth/logout`, `GET /api/portal/me` and `POST /api/portal/auth/passcode`, with lockout, a per-IP limit and events.

**Architecture:** Logic lives in `src/features/portal/` and takes a `PortalStore` (database access) and `now` as arguments, so it is tested with an in-memory fake, like `requirePortalSession(request, find, now)` already is. Route files only parse, call and wrap errors.

**Tech Stack:** Next.js 16.4.6 route handlers, Supabase (`getSupabase()`), Node `crypto`, Node's test runner.

**Spec:** `docs/superpowers/specs/2026-12-05-portal-auth-endpoints-design.md`, contract `../client_portal/docs/PORTAL-API.md`

## Global Constraints

- No new packages, no migration.
- Errors are `{ error: { code, message } }` via `portalError()`; `message` is plain English, safe to show a client.
- Every route starts with `requirePortalSession(request)`, except login which starts with `checkPortalSecret(request)`.
- Username is trimmed and lowercased. New passcode at least 10 characters (max 200). Passcodes are never trimmed.
- 5 wrong tries lock the username for 15 minutes. Max 20 login tries per IP per 15 minutes. Sessions last 30 days.
- Wrong username and wrong passcode give the same answer. `disabled` only after a correct passcode.
- Never log or store a passcode or a raw session token.
- `npm test` must not pick up helper files: do not name any `test-*` or `*-test`.
- **No commits** unless Danish asks (M1.1 to M1.3 are still uncommitted on `main`). Each task ends with tests and `npx tsc --noEmit` clean.

## Review Focus

1. Username typed with capitals or spaces (`"  Sam "`): logs in as `sam`.
2. Body that is not JSON, misses a field, has a number where a string belongs, or is huge: `400 bad_request`, no crash.
3. A lock that has run out: the right passcode logs in; a wrong one is try 1 again, not an instant re-lock.
4. 10 guesses sent at once: exactly 5 answer `wrong_details`, the rest `locked`, for real and unknown usernames alike.
5. Database failure: `500 server_error` in the portal error shape, with no database details.

## Files

| File | Responsibility |
| --- | --- |
| `src/features/portal/errors.ts` (modify) | `portalError` gains optional extra fields |
| `src/features/portal/store.ts` (new) | `PortalStore` type and the Supabase implementation |
| `src/features/portal/fake-store.ts` (new) | In-memory `PortalStore` for tests |
| `src/features/portal/lockout.ts` (new) | The 5-tries rule, for real and unknown usernames |
| `src/features/portal/login.ts` (new) | Login |
| `src/features/portal/account.ts` (new) | Me, logout, change passcode |
| `src/features/portal/request.ts` (new) | Body parsing, client IP, 500 wrapper |
| `src/app/api/portal/{auth/login,auth/logout,auth/passcode,me}/route.ts` (new) | Thin routes |
| `tests/portal-auth.live.mjs` (new) | Contract checks against the dev server |

---

### Task 1: Contract first

**Files:**
- Modify: `../client_portal/docs/PORTAL-API.md` ("Every request" and "Auth")
- Modify: `../client_portal/docs/MILESTONES.md` (M1.6)

- [ ] **Step 1: Edit the contract.** Add:
  - Login only: header `x-portal-client-ip` with the visitor's IP address, set by the portal server. Without it, all callers share one limit.
  - `423 locked` body: `{ "error": { "code": "locked", "message": "...", "retryAt": "<ISO>" } }`.
  - `423 locked` added to `POST /api/portal/auth/passcode` errors: a wrong `current` counts toward the same lockout.
  - `weak_passcode` also covers `next` equal to `current`, and over 200 characters.
  - `400 bad_request` (body not JSON, field missing or not text, too long) and `500 server_error` on any route.
  - Unknown usernames lock like real ones. `disabled` is only answered after a correct passcode.
- [ ] **Step 2: Edit M1.6** so `src/lib/core.ts` also sends `x-portal-client-ip` on login.

### Task 2: Store and lockout rule

**Files:**
- Create: `src/features/portal/store.ts`, `fake-store.ts`, `lockout.ts`
- Test: `src/features/portal/lockout.test.ts`

**Interfaces:**
- Produces:

```ts
// store.ts
export type LoginUser = {
  id: string; client_id: string; username: string; passcode_hash: string; must_change_passcode: boolean;
  failed_attempts: number; locked_until: string | null;
  disabled: boolean; // disabled_at set, or the client is archived
};
export type AttemptState = { failedAttempts: number; lockedUntil: string | null };
export type AuthEvent = {
  type: "login" | "login_failed" | "passcode_changed";
  portal_user_id: string | null;
  client_id: string | null;
  meta: { username: string; ip?: string; reason?: "wrong" | "locked" | "disabled" | "wrong_current" };
};
export type PortalStore = {
  findUserByUsername(username: string): Promise<LoginUser | null>;
  findUserById(id: string): Promise<LoginUser | null>;
  /** login + login_failed events with this meta.ip since `since`. */
  countTries(ip: string, since: Date): Promise<number>;
  /** Times of "wrong" tries on a username with no account (portal_user_id null), oldest first, newest 500. */
  unknownTries(username: string): Promise<Date[]>;
  /** Writes `next` only if failed_attempts still equals `expected`. False if someone else got there first. */
  claimAttempt(userId: string, expected: number, next: AttemptState): Promise<boolean>;
  clearAttempts(userId: string): Promise<void>;
  recordLogin(userId: string, now: Date): Promise<void>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  revokeSession(sessionId: string, now: Date): Promise<void>;
  revokeOtherSessions(userId: string, keepSessionId: string, now: Date): Promise<void>;
  /** Also sets must_change_passcode false and clears failed_attempts and locked_until. */
  setPasscode(userId: string, passcodeHash: string): Promise<void>;
  logEvent(event: AuthEvent): Promise<void>;
};
export const supabaseStore: PortalStore;

// fake-store.ts
export function fakeStore(users?: LoginUser[]): PortalStore & {
  users: LoginUser[];
  sessions: { id: string; userId: string; tokenHash: string; expiresAt: Date; revokedAt: Date | null }[];
  events: (AuthEvent & { at: Date })[];
  clock: Date; // used as the time of logged events
};

// lockout.ts
export const MAX_ATTEMPTS = 5;
export const WINDOW_MS = 15 * 60 * 1000;
export function registerAttempt(state: AttemptState, now: Date):
  { locked: true; retryAt: string } | { locked: false; next: AttemptState };
export function replay(tries: Date[]): AttemptState;
export function takeAttempt(store: PortalStore, username: string, user: LoginUser | null, now: Date):
  Promise<{ locked: true; retryAt: string } | { locked: false; user: LoginUser | null }>;
export function oneAtATime<T>(key: string, work: () => Promise<T>): Promise<T>;
```

- [ ] **Step 1: Write the failing tests** (`NOW = new Date("2026-12-05T12:00:00Z")`, `at(minutes)` = NOW plus minutes)

```ts
test("the fifth try is still allowed and sets a 15 minute lock", () => {
  assert.deepEqual(registerAttempt({ failedAttempts: 4, lockedUntil: null }, NOW), {
    locked: false, next: { failedAttempts: 5, lockedUntil: at(15).toISOString() },
  });
});
test("while locked, nothing is allowed", () => {
  const state = { failedAttempts: 5, lockedUntil: at(1).toISOString() };
  assert.deepEqual(registerAttempt(state, NOW), { locked: true, retryAt: at(1).toISOString() });
});
test("a lock that has run out starts counting from 1", () => {
  const state = { failedAttempts: 5, lockedUntil: NOW.toISOString() };
  assert.deepEqual(registerAttempt(state, NOW), { locked: false, next: { failedAttempts: 1, lockedUntil: null } });
});
test("replay gives the same state as the stored columns would", () => {
  assert.deepEqual(replay([at(-60), at(-50), at(-40), at(-30)]), { failedAttempts: 4, lockedUntil: null });
  assert.deepEqual(replay([at(-4), at(-3), at(-2), at(-1), at(0)]), { failedAttempts: 5, lockedUntil: at(15).toISOString() });
});
test("a claim lost to another request is retried on fresh data", async () => {
  const store = fakeStore([user({ failed_attempts: 3 })]);
  const stale = { ...store.users[0], failed_attempts: 2 };
  const result = await takeAttempt(store, "sam", stale, NOW);
  assert.equal(result.locked, false);
  assert.equal(store.users[0].failed_attempts, 4);
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, `lockout` not found.
- [ ] **Step 3: Implement** the three files. Notes:
  - Failed tries never expire on their own, only a finished lock or a success resets. `replay` applies `registerAttempt` to each time in order (skipping times that fall inside a lock), so unknown usernames behave exactly like real ones.
  - `takeAttempt` for a real user: `registerAttempt` on its columns, then `claimAttempt`; on false re-read with `findUserById` and retry, at most 10 times, then answer locked with `retryAt` = now + 1 minute. For `user === null`: `registerAttempt(replay(await store.unknownTries(username)), now)`.
  - `oneAtATime` chains promises per key in a `Map` and deletes the entry when the chain is idle. It covers unknown usernames, which have no row to claim.
  - `supabaseStore` throws on any database error. `countTries` and `unknownTries` filter on `meta->>ip`, `meta->>username`, `meta->>reason`.
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS, no errors.

### Task 3: Login

**Files:**
- Create: `src/features/portal/login.ts`
- Modify: `src/features/portal/errors.ts`
- Test: `src/features/portal/login.test.ts`

**Interfaces:**
- Consumes: Task 2; `hashPasscode`, `verifyPasscode`, `createSessionToken`, `hashToken` from `./auth`.
- Produces:
  - `portalError(status: number, code: string, message: string, extra?: Record<string, string>): Response` (extra goes inside `error`).
  - `login(input: { username: string; passcode: string }, ip: string, store: PortalStore = supabaseStore, now = new Date()): Promise<Response>`

Order inside `login`:
1. Trim and lowercase the username.
2. `countTries(ip, now - 15 min) >= 20`: `429 rate_limited`, no event (so the window drains).
3. Then, inside `oneAtATime(username, ...)`: find the user, `takeAttempt`. Locked: log `login_failed` reason `locked`, `423 locked` with `retryAt`.
4. Verify against the user's hash, or against a dummy hash made once with `hashPasscode` when there is no user.
5. No user or wrong passcode: log `login_failed` reason `wrong`, `401 wrong_details`.
6. Disabled: `clearAttempts`, log `login_failed` reason `disabled`, `401 disabled`.
7. `clearAttempts`, `createSession` (hash of the token, now + 30 days), `recordLogin`, log `login`, `200 { token, expiresAt, mustChangePasscode }`.

Messages: wrong_details "Username or passcode is wrong." · locked "Too many wrong tries. Please wait 15 minutes and try again." · disabled "This login is turned off. Message us if you need it back." · rate_limited "Too many login tries. Please wait a few minutes."

- [ ] **Step 1: Write the failing tests.** User `sam`, passcode `"correct-horse-1"`, hash made in a `before` hook. `code(res)` reads `(await res.json()).error.code`.

| Test name | Setup and call | Asserts |
| --- | --- | --- |
| a right login returns a token, stored only as a hash | `login({username:"sam", passcode})` | 200; `expiresAt` = NOW + 30 days; `mustChangePasscode`; `sessions[0].tokenHash === hashToken(token)`; one `login` event with `meta.ip`; `JSON.stringify(events)` contains neither passcode nor token |
| capitals and spaces in the username still log in | `"  Sam "` | 200 |
| wrong passcode and unknown username answer the same | one of each | both 401, identical JSON bodies |
| the sixth wrong try is locked, known or unknown | 6 sequential wrong tries for `sam` and for `nobody` | statuses `[401,401,401,401,401,423]`; `retryAt` = NOW + 15 min |
| the right passcode is refused while locked | 5 wrong, then right | 423 |
| after the lock a wrong try is try 1 and the right one works | 5 wrong, then at NOW+15 min: wrong, right | 401, 200; `failed_attempts` 0 |
| ten guesses at once get five answers | `Promise.all` of 10 wrong, for `sam` and for `nobody` | 5 × 401, 5 × 423 |
| disabled shows only with the right passcode | disabled user: wrong, right | `wrong_details`, then `disabled`; no session |
| the 21st try from one IP is rate limited | 20 tries on 20 unknown names, then right login; then same login from another IP | 429 `rate_limited`, then 200 |
| the IP limit lifts after 15 minutes | after the above, at NOW+16 min | 200 |

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, `login` not found.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit`. Expected: PASS.

### Task 4: Me, logout, passcode, and the routes

**Files:**
- Create: `src/features/portal/account.ts`, `request.ts`, and the four `route.ts` files
- Test: `src/features/portal/account.test.ts`, `request.test.ts`

**Interfaces:**
- Consumes: `login`, `takeAttempt`, `oneAtATime`, `PortalStore`, `PortalSession` from `./guard`.
- Produces:
  - `me(session: PortalSession): Response`: `200 { user: { displayName, username, mustChangePasscode }, client: { name, company } }`, no ids.
  - `logout(session: PortalSession, store = supabaseStore, now = new Date()): Promise<Response>`: 204.
  - `changePasscode(session, input: { current: string; next: string }, store = supabaseStore, now = new Date()): Promise<Response>`
  - `readFields<K extends string>(request: Request, names: readonly K[]): Promise<Record<K, string> | Response>`: `400 bad_request` unless the body is a JSON object of at most 10,000 characters where each name is a non-empty string; `username` at most 100, others at most 1,000 here.
  - `clientIp(request: Request): string`: trimmed `x-portal-client-ip` cut to 64 characters, else `"unknown"`.
  - `handle(work: () => Promise<Response>): Promise<Response>`: on throw, `console.error("[api/portal]", e)` and `500 server_error` "Something went wrong. Please try again."

`login` and `changePasscode` treat a passcode over 200 characters as wrong (login, current) or weak (next). A blank-after-trim username is `bad_request`.

Order inside `changePasscode`:
1. `next` shorter than 10 or longer than 200: `400 weak_passcode` "Use a passcode of 10 to 200 characters." (costs no try).
2. Inside `oneAtATime(session.user.username, ...)`: re-read the user, `takeAttempt`. Locked: `423 locked`.
3. `current` wrong: log `login_failed` reason `wrong_current` (no ip, so it does not count toward the IP limit), `401 wrong_details` "Your current passcode is wrong."
4. `next === current`: `clearAttempts`, `400 weak_passcode` "Choose a passcode different from the current one."
5. `revokeOtherSessions` first, then `setPasscode`, log `passcode_changed`, 204.

Routes follow this shape (`me` is `GET`; logout and passcode use `requirePortalSession`; login uses `checkPortalSecret`, `readFields`, `clientIp`):

```ts
export function POST(request: Request) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    return logout(session);
  });
}
```

- [ ] **Step 1: Write the failing tests.**

| Test name | Asserts |
| --- | --- |
| me returns the contract's fields only | exact `deepEqual`, no ids |
| logout revokes this session only | 204; that session `revokedAt` set, the other null |
| a passcode change revokes the other sessions and keeps this one | 204; others revoked; `mustChangePasscode` false; old passcode fails `login`, new one 200; `passcode_changed` event |
| a short or unchanged passcode is weak | `"123456789"` → `weak_passcode`, `failed_attempts` 0; `next === current` → `weak_passcode`; hash unchanged |
| a wrong current passcode counts toward the lockout | 5 × `wrong_details`, 6th `locked`, then `login` also 423 |
| bad bodies are bad_request | `readFields` for `"not json"`, `"[]"`, `"null"`, `{}`, `{username:1,passcode:"x"}`, `{username:"a",passcode:""}`, an 11,000 character body: all 400 `bad_request` |
| the client IP comes from the header | trimmed value; `"unknown"` without it; cut to 64 |
| a failure is a plain 500 | `handle` with a throw `"db: secret detail"`: 500 `server_error`, body lacks `"secret detail"` |

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement** `account.ts`, `request.ts`, the routes. Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` first.
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit`, `npx eslint src tests`. Expected: all clean.

### Task 5: Live check and logs

**Files:**
- Create: `tests/portal-auth.live.mjs`
- Modify: `docs/PROGRESS.md`, `../client_portal/docs/MILESTONES.md`, `../client_portal/docs/PROGRESS.md`

- [ ] **Step 1: Write the script.** It creates a client named `ZZ auth check` and users `zz-check-<random>` with the secret key, calls `http://localhost:3000` with real headers, prints `PASS`/`FAIL` per check, exits 1 on any fail, and never prints secrets, tokens or passcodes. Checks: right login; me; wrong passcode; unknown username gives the same body; 6th wrong try locked; disabled user; expired token (set `expires_at` in the past); logout then same token is `no_session`; bad secret; passcode change revokes the other session; bad body; 21st try from one IP. In a `finally`, delete events whose `meta->>username` starts with the run's prefix, then the users (sessions cascade), then the client, and confirm none remain.
- [ ] **Step 2: Run** with `npm run dev` up:
  `node --env-file=.env.local --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./tests/register.mjs tests/portal-auth.live.mjs`
  Expected: every line `PASS`, exit 0, cleanup confirmed.
- [ ] **Step 3: Update logs.** Tick M1.4 only if step 2 passed. In Core's PROGRESS add a dated log entry and update "Current state", "Client portal API", "Tests" and "Next up" (M1.5). Note the contract change in the portal's PROGRESS.
