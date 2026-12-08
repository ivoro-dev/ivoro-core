import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { hashToken } from "./auth";
import { checkPortalSecret, requirePortalSession, type SessionRecord } from "./guard";

const SECRET = "test-portal-secret";
const NOW = new Date("2026-12-05T12:00:00Z");

beforeEach(() => {
  process.env.PORTAL_API_SECRET = SECRET;
});

function request(headers: Record<string, string> = { "x-portal-secret": SECRET, authorization: "Bearer good-token" }) {
  return new Request("http://core.test/api/portal/me", { headers });
}

function record(change: { session?: Partial<SessionRecord>; user?: object; client?: object } = {}): SessionRecord {
  return {
    id: "s1",
    expires_at: "2026-12-06T12:00:00Z",
    revoked_at: null,
    ...change.session,
    user: {
      id: "u1",
      username: "sam",
      display_name: "Sam",
      must_change_passcode: false,
      disabled_at: null,
      ...change.user,
      client: { id: "c1", name: "Acme", company: "Acme Ltd", is_demo: false, archived_at: null, ...change.client },
    },
  };
}

// Stands in for the database: knows one token, by its hash only.
const store = (found: SessionRecord) => async (tokenHash: string) =>
  tokenHash === hashToken("good-token") ? found : null;

async function refused(result: unknown, code: string) {
  assert.ok(result instanceof Response, "expected an error response");
  assert.equal(result.status, 401);
  const body = await result.json();
  assert.equal(body.error.code, code);
  assert.ok(body.error.message.length > 0);
  assert.deepEqual(Object.keys(body.error).sort(), ["code", "message"]);
}

test("a valid secret and token return the user and client", async () => {
  const result = await requirePortalSession(request(), store(record()), NOW);
  assert.deepEqual(result, {
    sessionId: "s1",
    user: { id: "u1", username: "sam", displayName: "Sam", mustChangePasscode: false },
    client: { id: "c1", name: "Acme", company: "Acme Ltd", isDemo: false },
  });
});

test("a missing or wrong secret is bad_secret, and the database is not asked", async () => {
  let asked = false;
  const spy = async () => {
    asked = true;
    return record();
  };
  for (const secret of [undefined, "", "wrong", `${SECRET}x`]) {
    const headers: Record<string, string> = { authorization: "Bearer good-token" };
    if (secret !== undefined) headers["x-portal-secret"] = secret;
    await refused(await requirePortalSession(request(headers), spy, NOW), "bad_secret");
  }
  assert.equal(asked, false);
});

test("with no secret configured nothing gets in", () => {
  process.env.PORTAL_API_SECRET = "";
  assert.throws(() => checkPortalSecret(request({ "x-portal-secret": "" })), /PORTAL_API_SECRET/);
  delete process.env.PORTAL_API_SECRET;
  assert.throws(() => checkPortalSecret(request()), /PORTAL_API_SECRET/);
});

test("the secret check alone passes a right secret (used by login)", () => {
  assert.equal(checkPortalSecret(request({ "x-portal-secret": SECRET })), null);
});

test("a missing, malformed or unknown token is no_session", async () => {
  for (const authorization of [undefined, "", "Bearer", "good-token", "Basic good-token", "Bearer other-token"]) {
    const headers: Record<string, string> = { "x-portal-secret": SECRET };
    if (authorization !== undefined) headers.authorization = authorization;
    await refused(await requirePortalSession(request(headers), store(record()), NOW), "no_session");
  }
});

test("an expired token is no_session, including at the exact expiry", async () => {
  for (const expires_at of ["2026-12-05T11:59:59Z", "2026-12-05T12:00:00Z"]) {
    const found = record({ session: { expires_at } });
    await refused(await requirePortalSession(request(), store(found), NOW), "no_session");
  }
});

test("a revoked token is no_session", async () => {
  const found = record({ session: { revoked_at: "2026-12-05T10:00:00Z" } });
  await refused(await requirePortalSession(request(), store(found), NOW), "no_session");
});

test("a disabled user is told so, even though disabling also revokes the session", async () => {
  const found = record({
    session: { revoked_at: "2026-12-05T10:00:00Z" },
    user: { disabled_at: "2026-12-05T10:00:00Z" },
  });
  await refused(await requirePortalSession(request(), store(found), NOW), "disabled");
});

test("a user of an archived client is disabled", async () => {
  const found = record({ client: { archived_at: "2026-12-01T00:00:00Z" } });
  await refused(await requirePortalSession(request(), store(found), NOW), "disabled");
});
