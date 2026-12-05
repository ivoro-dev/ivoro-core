import assert from "node:assert/strict";
import { before, test } from "node:test";
import { hashPasscode, hashToken } from "./auth";
import { fakeStore, user } from "./fake-store";
import { login } from "./login";

const NOW = new Date("2026-12-05T12:00:00Z");
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
const RIGHT = "correct-horse-1";
const IP = "203.0.113.7";

let hash: string;
before(async () => {
  hash = await hashPasscode(RIGHT);
});

const withSam = (change: Parameters<typeof user>[0] = {}) => fakeStore([user({ passcode_hash: hash, ...change })]);

type Store = ReturnType<typeof fakeStore>;
const attempt = (store: Store, username: string, passcode = "wrong-passcode", now = NOW, ip = IP) => {
  store.clock = now;
  return login({ username, passcode }, ip, store, now);
};
const code = async (res: Response) => (await res.json()).error.code as string;

test("a right login returns a token, stored only as a hash", async () => {
  const store = withSam();
  const res = await attempt(store, "sam", RIGHT);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.expiresAt, at(30 * 24 * 60).toISOString());
  assert.equal(body.mustChangePasscode, true);
  assert.equal(store.sessions[0].tokenHash, hashToken(body.token));
  assert.equal(store.events.length, 1);
  assert.equal(store.events[0].type, "login");
  assert.equal(store.events[0].meta.ip, IP);
  const logged = JSON.stringify(store.events);
  assert.ok(!logged.includes(RIGHT) && !logged.includes(body.token));
});

test("capitals and spaces in the username still log in", async () => {
  assert.equal((await attempt(withSam(), "  Sam ", RIGHT)).status, 200);
});

test("wrong passcode and unknown username answer the same", async () => {
  const store = withSam();
  const wrong = await attempt(store, "sam");
  const unknown = await attempt(store, "nobody");
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await wrong.json(), await unknown.json());
});

test("the sixth wrong try is locked, known or unknown", async () => {
  for (const username of ["sam", "nobody"]) {
    const store = withSam();
    const statuses: number[] = [];
    let last!: Response;
    for (let i = 0; i < 6; i++) {
      last = await attempt(store, username);
      statuses.push(last.status);
    }
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 423], username);
    const { error } = await last.json();
    assert.equal(error.code, "locked");
    assert.equal(error.retryAt, at(15).toISOString());
  }
});

test("the right passcode is refused while locked", async () => {
  const store = withSam();
  for (let i = 0; i < 5; i++) await attempt(store, "sam");
  assert.equal((await attempt(store, "sam", RIGHT)).status, 423);
  assert.equal(store.sessions.length, 0);
});

test("after the lock a wrong try is try 1 and the right one works", async () => {
  for (const username of ["sam", "nobody"]) {
    const store = withSam();
    for (let i = 0; i < 5; i++) await attempt(store, username);
    assert.equal((await attempt(store, username, "wrong-passcode", at(15))).status, 401, username);
    assert.equal((await attempt(store, username, "wrong-passcode", at(15))).status, 401, username);
    if (username === "sam") {
      assert.equal((await attempt(store, "sam", RIGHT, at(15))).status, 200);
      assert.equal(store.users[0].failed_attempts, 0);
    }
  }
});

test("ten guesses at once get five answers", async () => {
  for (const username of ["sam", "nobody"]) {
    const store = withSam();
    const results = await Promise.all(Array.from({ length: 10 }, () => attempt(store, username)));
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 423, 423, 423, 423, 423], username);
  }
});

test("disabled shows only with the right passcode", async () => {
  const store = withSam({ disabled: true });
  assert.equal(await code(await attempt(store, "sam")), "wrong_details");
  assert.equal(await code(await attempt(store, "sam", RIGHT)), "disabled");
  assert.equal(store.sessions.length, 0);
});

test("the 21st try from one IP is rate limited, and the limit lifts after 15 minutes", async () => {
  const store = withSam();
  for (let i = 0; i < 20; i++) await attempt(store, `nobody${i}`);
  const limited = await attempt(store, "sam", RIGHT);
  assert.equal(limited.status, 429);
  assert.equal(await code(limited), "rate_limited");
  assert.equal(store.events.length, 20, "a refused try is not logged, so the window drains");
  assert.equal((await attempt(store, "sam", RIGHT, NOW, "198.51.100.1")).status, 200);
  assert.equal((await attempt(store, "sam", RIGHT, at(16))).status, 200);
});

test("a locked answer is the same for a real and an unknown username", async () => {
  const bodies: unknown[] = [];
  for (const username of ["sam", "nobody"]) {
    const store = withSam();
    for (let i = 0; i < 5; i++) {
      // The database stamps an event a little after the request began.
      store.clock = new Date(NOW.getTime() + 2000);
      await login({ username, passcode: "wrong-passcode" }, IP, store, NOW);
    }
    bodies.push(await (await attempt(store, username)).json());
  }
  assert.deepEqual(bodies[0], bodies[1]);
});

test("tries sent at once from one IP cannot pass the limit", async () => {
  const store = withSam();
  const results = await Promise.all(Array.from({ length: 40 }, (_, i) => attempt(store, `nobody${i}`)));
  const statuses = results.map((r) => r.status);
  assert.equal(statuses.filter((s) => s === 401).length, 20);
  assert.equal(statuses.filter((s) => s === 429).length, 20);
});

test("a username that looks like a queue key does not hang", async () => {
  assert.equal((await attempt(withSam(), `ip:${IP}`)).status, 401);
});
