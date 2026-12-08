import assert from "node:assert/strict";
import { test } from "node:test";
import { clientIp, handle, readFields } from "./request";

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://core.test/api/portal/auth/login", { method: "POST", body, headers });

test("good fields are returned as they were sent", async () => {
  const result = await readFields(post('{"username":" Sam ","passcode":" pass "}'), ["username", "passcode"]);
  assert.deepEqual(result, { username: " Sam ", passcode: " pass " });
});

test("bad bodies are bad_request", async () => {
  const bodies = [
    "not json",
    "",
    "[]",
    "null",
    "{}",
    '{"username":1,"passcode":"x"}',
    '{"username":"a","passcode":""}',
    JSON.stringify({ username: "a".repeat(101), passcode: "x" }),
    JSON.stringify({ username: "a", passcode: "x".repeat(1001) }),
    JSON.stringify({ username: "a", passcode: "x", pad: "y".repeat(11_000) }),
  ];
  for (const body of bodies) {
    const result = await readFields(post(body), ["username", "passcode"]);
    assert.ok(result instanceof Response, body.slice(0, 40));
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error.code, "bad_request");
  }
});

test("the client IP comes from the header", () => {
  assert.equal(clientIp(post("{}", { "x-portal-client-ip": "  203.0.113.7 " })), "203.0.113.7");
  assert.equal(clientIp(post("{}")), "unknown");
  assert.equal(clientIp(post("{}", { "x-portal-client-ip": "1".repeat(100) })).length, 64);
});

test("a failure is a plain 500", async (t) => {
  const logged = t.mock.method(console, "error", () => {});
  const res = await handle(async () => {
    throw new Error("db: secret detail");
  });
  assert.equal(res.status, 500);
  const text = await res.text();
  assert.equal(JSON.parse(text).error.code, "server_error");
  assert.ok(!text.includes("secret detail"));
  assert.equal(logged.mock.callCount(), 1);
});

test("a declared body over the limit is refused without a read", async () => {
  const req = post("{}", { "content-length": "999999" });
  const result = await readFields(req, ["username"]);
  assert.ok(result instanceof Response);
  assert.equal(result.status, 400);
  assert.equal(req.bodyUsed, false);
});
