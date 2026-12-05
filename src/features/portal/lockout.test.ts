import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeStore, user } from "./fake-store";
import { registerAttempt, replay, takeAttempt } from "./lockout";

const NOW = new Date("2026-12-05T12:00:00Z");
const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

test("the fifth try is still allowed and sets a 15 minute lock", () => {
  assert.deepEqual(registerAttempt({ failedAttempts: 4, lockedUntil: null }, NOW), {
    locked: false,
    next: { failedAttempts: 5, lockedUntil: at(15).toISOString() },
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
  assert.deepEqual(replay([at(-4), at(-3), at(-2), at(-1), at(0)]), {
    failedAttempts: 5,
    lockedUntil: at(15).toISOString(),
  });
});

test("a claim lost to another request is retried on fresh data", async () => {
  const store = fakeStore([user({ failed_attempts: 3 })]);
  const stale = { ...store.users[0], failed_attempts: 2 };
  const result = await takeAttempt(store, "sam", stale, NOW);
  assert.equal(result.locked, false);
  assert.equal(store.users[0].failed_attempts, 4);
});
