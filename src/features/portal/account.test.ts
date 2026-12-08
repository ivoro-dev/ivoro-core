import assert from "node:assert/strict";
import { before, test } from "node:test";
import { changePasscode, logout, me } from "./account";
import { hashPasscode } from "./auth";
import { fakeStore, user } from "./fake-store";
import type { PortalSession } from "./guard";
import { login } from "./login";

const NOW = new Date("2026-12-05T12:00:00Z");
const OLD = "correct-horse-1";
const NEW = "battery-staple-2";

let hash: string;
before(async () => {
  hash = await hashPasscode(OLD);
});

const session: PortalSession = {
  sessionId: "s1",
  user: { id: "u1", username: "sam", displayName: "Sam", mustChangePasscode: true },
  client: { id: "c1", name: "Acme", company: "Acme Ltd", isDemo: false },
};

async function twoSessions() {
  const store = fakeStore([user({ passcode_hash: hash })]);
  await store.createSession("u1", "this", NOW);
  await store.createSession("u1", "other", NOW);
  return store;
}

const change = (store: ReturnType<typeof fakeStore>, current: string, next: string) =>
  changePasscode(session, { current, next }, store, NOW);
const code = async (res: Response) => (await res.json()).error.code as string;
const signIn = (store: ReturnType<typeof fakeStore>, passcode: string) =>
  login({ username: "sam", passcode }, "203.0.113.7", store, NOW);

test("me returns the contract's fields only", async () => {
  const res = me(session);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    user: { displayName: "Sam", username: "sam", mustChangePasscode: true },
    client: { name: "Acme", company: "Acme Ltd", isDemo: false },
  });
});

test("logout revokes this session only", async () => {
  const store = await twoSessions();
  const res = await logout(session, store, NOW);
  assert.equal(res.status, 204);
  assert.deepEqual(store.sessions.map((s) => s.revokedAt), [NOW, null]);
});

test("a passcode change revokes the other sessions and keeps this one", async () => {
  const store = await twoSessions();
  assert.equal((await change(store, OLD, NEW)).status, 204);
  assert.deepEqual(store.sessions.map((s) => s.revokedAt), [null, NOW]);
  assert.equal(store.users[0].must_change_passcode, false);
  assert.equal(store.events.at(-1)?.type, "passcode_changed");
  assert.equal((await signIn(store, OLD)).status, 401);
  assert.equal((await signIn(store, NEW)).status, 200);
});

test("a short, long or unchanged passcode is weak", async () => {
  const store = await twoSessions();
  for (const next of ["123456789", "x".repeat(201)]) {
    const res = await change(store, OLD, next);
    assert.equal(res.status, 400);
    assert.equal(await code(res), "weak_passcode");
  }
  assert.equal(store.users[0].failed_attempts, 0);
  assert.equal(await code(await change(store, OLD, OLD)), "weak_passcode");
  assert.equal(store.users[0].passcode_hash, hash);
  assert.equal(store.users[0].failed_attempts, 0);
});

test("a wrong current passcode counts toward the lockout", async () => {
  const store = await twoSessions();
  for (let i = 0; i < 5; i++) assert.equal(await code(await change(store, "wrong-passcode", NEW)), "wrong_details");
  const locked = await change(store, OLD, NEW);
  assert.equal(locked.status, 423);
  assert.equal((await signIn(store, OLD)).status, 423);
  assert.ok(store.events.every((e) => e.type !== "login_failed" || e.meta.reason !== "wrong_current" || !e.meta.ip));
  assert.equal(store.users[0].passcode_hash, hash);
});
