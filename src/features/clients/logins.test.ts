import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyPasscode } from "@/features/portal/auth";
import { fakeLoginStore, login } from "./fake-store";
import { createLogin, generatePasscode, resetPasscode, setLoginDisabled } from "./logins";

const NOW = new Date("2026-12-05T12:00:00Z");
const input = { username: "sam", displayName: "Sam Lee", email: "" };

const failed = (result: { error: string } | object) => ("error" in result ? result.error : "");
function passcodeOf(result: { passcode: string } | { error: string }) {
  assert.ok("passcode" in result, failed(result));
  return result.passcode;
}

test("a passcode is 16 characters with no look-alikes, and never the same twice", () => {
  const made = Array.from({ length: 200 }, generatePasscode);
  for (const passcode of made) assert.match(passcode, /^[a-hjkmnp-zA-HJKMNP-Z2-9]{16}$/);
  assert.equal(new Set(made).size, made.length);
});

test("a new login stores only the hash of the passcode it returns", async () => {
  const store = fakeLoginStore(["c1"]);
  const passcode = passcodeOf(await createLogin("c1", input, store));
  const [row] = store.logins;
  assert.ok(await verifyPasscode(passcode, row.passcode_hash));
  assert.ok(!JSON.stringify(row).includes(passcode));
  assert.equal(row.must_change_passcode, true);
  assert.equal(row.email, null);
});

test("a username is trimmed and lowercased", async () => {
  const store = fakeLoginStore(["c1"]);
  const result = await createLogin("c1", { ...input, username: "  Sam.Lee-2_x " }, store);
  assert.ok("username" in result);
  assert.equal(result.username, "sam.lee-2_x");
  assert.equal(store.logins[0].username, "sam.lee-2_x");
});

for (const username of ["", "sam lee", "sam@acme.com", "sämi", "a".repeat(65)]) {
  test(`the username ${JSON.stringify(username)} is refused`, async () => {
    const store = fakeLoginStore(["c1"]);
    assert.match(failed(await createLogin("c1", { ...input, username }, store)), /username/i);
    assert.equal(store.logins.length, 0);
  });
}

test("a login needs a display name", async () => {
  const store = fakeLoginStore(["c1"]);
  assert.match(failed(await createLogin("c1", { ...input, displayName: "  " }, store)), /name/i);
  assert.equal(store.logins.length, 0);
});

test("a username already used by another client is refused", async () => {
  const store = fakeLoginStore(["c1", "c2"]);
  passcodeOf(await createLogin("c1", input, store));
  assert.match(failed(await createLogin("c2", input, store)), /taken/i);
  assert.equal(store.logins.length, 1);
});

test("a client gets one login, even when asked twice at once", async () => {
  const store = fakeLoginStore(["c1"]);
  const results = await Promise.all([
    createLogin("c1", input, store),
    createLogin("c1", { ...input, username: "alex" }, store),
  ]);
  assert.equal(results.filter((r) => "passcode" in r).length, 1);
  assert.equal(store.logins.length, 1);
});

test("an unknown or archived client gets no login", async () => {
  const store = fakeLoginStore(["c1"], { archived: ["c1"] });
  assert.match(failed(await createLogin("c1", input, store)), /archived/i);
  assert.match(failed(await createLogin("nope", input, store)), /not found/i);
  assert.equal(store.logins.length, 0);
});

test("reset gives a new passcode, ends sessions, clears the lock and forces a change", async () => {
  const store = fakeLoginStore(
    ["c1"],
    {},
    login({ passcode_hash: "old", must_change_passcode: false, failed_attempts: 5, locked_until: NOW.toISOString() }),
  );
  store.sessions.push({ userId: "u1", revoked: false }, { userId: "u2", revoked: false });

  const passcode = passcodeOf(await resetPasscode("c1", "u1", store, NOW));
  const [row] = store.logins;
  assert.ok(await verifyPasscode(passcode, row.passcode_hash));
  assert.equal(row.must_change_passcode, true);
  assert.equal(row.failed_attempts, 0);
  assert.equal(row.locked_until, null);
  assert.deepEqual(
    store.sessions.map((s) => s.revoked),
    [true, false],
  );
});

test("reset leaves a disabled login disabled", async () => {
  const store = fakeLoginStore(["c1"], {}, login({ disabled_at: NOW.toISOString() }));
  passcodeOf(await resetPasscode("c1", "u1", store, NOW));
  assert.equal(store.logins[0].disabled_at, NOW.toISOString());
});

test("disable ends sessions; enable clears the lock and brings no session back", async () => {
  const store = fakeLoginStore(["c1"], {}, login({ failed_attempts: 3 }));
  store.sessions.push({ userId: "u1", revoked: false });

  assert.deepEqual(await setLoginDisabled("c1", "u1", true, store, NOW), {});
  assert.equal(store.logins[0].disabled_at, NOW.toISOString());
  assert.equal(store.sessions[0].revoked, true);

  // A login request that was already running when the login was disabled.
  store.sessions.push({ userId: "u1", revoked: false });
  assert.deepEqual(await setLoginDisabled("c1", "u1", false, store, NOW), {});
  assert.equal(store.logins[0].disabled_at, null);
  assert.equal(store.logins[0].failed_attempts, 0);
  assert.deepEqual(
    store.sessions.map((s) => s.revoked),
    [true, true],
  );
});

test("a login cannot be changed through another client", async () => {
  const store = fakeLoginStore(["c1", "c2"], {}, login({ passcode_hash: "old" }));
  assert.match(failed(await resetPasscode("c2", "u1", store, NOW)), /not found/i);
  assert.match(failed(await setLoginDisabled("c2", "u1", true, store, NOW)), /not found/i);
  assert.equal(store.logins[0].passcode_hash, "old");
  assert.equal(store.logins[0].disabled_at, null);
});
