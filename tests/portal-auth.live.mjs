// Checks the "Auth" cases of ../client_portal/docs/PORTAL-API.md against a running Core and the live database.
// Creates its own client and logins, and removes them and their events afterwards.
// Run with `npm run dev` up:
//   node --env-file=.env.local --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
//     --import ./tests/register.mjs tests/portal-auth.live.mjs
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { hashPasscode, hashToken } from "../src/features/portal/auth.ts";

const BASE = process.env.CORE_URL ?? "http://localhost:3000";
const { SUPABASE_URL, SUPABASE_SECRET_KEY, PORTAL_API_SECRET } = process.env;
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const run = randomBytes(4).toString("hex");
const prefix = `zz-check-${run}-`;
const PASS = `right-${randomBytes(8).toString("hex")}`;
const NEXT = `next-${randomBytes(8).toString("hex")}`;
let ipCount = 0;
const newIp = () => `test-${run}-${++ipCount}`;

let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : ` (${detail})`}`);
}
const must = ({ data, error }) => {
  if (error) throw new Error(error.message);
  return data;
};

// Only status and error code are ever printed: bodies can hold a token.
async function call(method, path, { body, raw, token, ip, secret = PORTAL_API_SECRET } = {}) {
  const headers = { "x-portal-secret": secret };
  if (token) headers.authorization = `Bearer ${token}`;
  if (ip) headers["x-portal-client-ip"] = ip;
  const res = await fetch(`${BASE}/api/portal${path}`, {
    method,
    headers,
    body: raw ?? (body && JSON.stringify(body)),
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, code: json?.error?.code };
}
const is = (name, res, status, code) =>
  check(name, res.status === status && res.code === code, `got ${res.status} ${res.code ?? ""}`);

const signIn = (username, passcode = PASS, ip = newIp()) =>
  call("POST", "/auth/login", { body: { username, passcode }, ip });

let clientId;
try {
  clientId = must(await db.from("clients").insert({ name: "ZZ auth check" }).select("id").single()).id;
  const passcode_hash = await hashPasscode(PASS);
  const addUser = async (name) => {
    const username = prefix + name;
    must(await db.from("portal_users").insert({ client_id: clientId, username, passcode_hash, display_name: "ZZ" }));
    return username;
  };
  const sam = await addUser("sam");
  const burst = await addUser("burst");
  const off = await addUser("off");

  const first = await signIn(`  ${sam.toUpperCase()} `);
  check("right login (capitals and spaces)", first.status === 200 && first.json.mustChangePasscode === true);
  const token = first.json?.token;
  const days = (new Date(first.json?.expiresAt) - Date.now()) / 86_400_000;
  check("session lasts 30 days", days > 29.9 && days < 30.1);

  const who = await call("GET", "/me", { token });
  check(
    "me",
    who.status === 200 && who.json.user.username === sam && who.json.client.name === "ZZ auth check",
    `got ${who.status} ${who.code ?? ""}`,
  );

  const wrong = await signIn(sam, "wrong-passcode");
  is("wrong passcode", wrong, 401, "wrong_details");
  const unknown = await signIn(`${prefix}nobody`, "wrong-passcode");
  check("unknown username answers the same", JSON.stringify(unknown.json) === JSON.stringify(wrong.json));

  for (const [label, username] of [["real", burst], ["unknown", `${prefix}ghost`]]) {
    const results = await Promise.all(Array.from({ length: 10 }, () => signIn(username, "wrong-passcode")));
    const statuses = results.map((r) => r.status).sort().join(",");
    check(`ten guesses at once, ${label}: five answered, five locked`, statuses === "401,401,401,401,401,423,423,423,423,423", statuses);
  }
  for (const [label, username] of [["real", await addUser("slow")], ["unknown", `${prefix}phantom`]]) {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await signIn(username, "wrong-passcode"));
    const statuses = results.map((r) => r.status).join(",");
    check(`sixth wrong try locked, ${label}`, statuses === "401,401,401,401,401,423", statuses);
    // Same format and timing for both, or the lock shows which usernames exist.
    const retryAt = results[5].json?.error?.retryAt ?? "";
    const wait = (new Date(retryAt) - Date.now()) / 60_000;
    check(`locked answer has a plain UTC retryAt, ${label}`, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(retryAt) && wait > 14 && wait <= 15.1);
  }

  must(await db.from("portal_users").update({ disabled_at: new Date().toISOString() }).eq("username", off));
  is("disabled user, wrong passcode", await signIn(off, "wrong-passcode"), 401, "wrong_details");
  is("disabled user, right passcode", await signIn(off), 401, "disabled");

  const old = (await signIn(sam)).json?.token;
  must(await db.from("portal_sessions").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("token_hash", hashToken(old)));
  is("expired token", await call("GET", "/me", { token: old }), 401, "no_session");

  const gone = (await signIn(sam)).json?.token;
  check("logout", (await call("POST", "/auth/logout", { token: gone })).status === 204);
  is("revoked token after logout", await call("GET", "/me", { token: gone }), 401, "no_session");

  is("bad secret on login", await call("POST", "/auth/login", { secret: "wrong", body: { username: sam, passcode: PASS } }), 401, "bad_secret");
  is("bad secret on me", await call("GET", "/me", { token, secret: "wrong" }), 401, "bad_secret");
  is("no token", await call("GET", "/me"), 401, "no_session");
  is("body not JSON", await call("POST", "/auth/login", { raw: "not json", ip: newIp() }), 400, "bad_request");
  is("passcode not text", await call("POST", "/auth/login", { body: { username: sam, passcode: 5 }, ip: newIp() }), 400, "bad_request");

  const other = (await signIn(sam)).json?.token;
  const change = (current, next) => call("POST", "/auth/passcode", { token, body: { current, next } });
  is("weak passcode", await change(PASS, "short"), 400, "weak_passcode");
  is("wrong current passcode", await change("wrong-passcode", NEXT), 401, "wrong_details");
  check("passcode change", (await change(PASS, NEXT)).status === 204);
  is("other session revoked by the change", await call("GET", "/me", { token: other }), 401, "no_session");
  const kept = await call("GET", "/me", { token });
  check("this session kept, passcode no longer to be changed", kept.status === 200 && kept.json.user.mustChangePasscode === false);
  is("old passcode refused", await signIn(sam), 401, "wrong_details");
  check("new passcode works", (await signIn(sam, NEXT)).status === 200);

  const ip = newIp();
  for (let i = 0; i < 20; i++) await signIn(`${prefix}ip${i}`, "wrong-passcode", ip);
  is("21st try from one IP", await signIn(sam, NEXT, ip), 429, "rate_limited");

  const burstIp = newIp();
  const together = await Promise.all(Array.from({ length: 30 }, (_, i) => signIn(`${prefix}b${i}`, "wrong-passcode", burstIp)));
  const limited = together.filter((r) => r.status === 429).length;
  check("30 tries at once from one IP: 20 answered, 10 limited", limited === 10, `${limited} limited`);
  check("another IP is not limited", (await signIn(sam, NEXT)).status === 200);

  const events = must(await db.from("portal_events").select("type, meta").like("meta->>username", `${prefix}%`));
  const types = new Set(events.map((e) => e.type));
  check("events logged", ["login", "login_failed", "passcode_changed"].every((t) => types.has(t)));
  const logged = JSON.stringify(events);
  check("no passcode or token in events", [PASS, NEXT, token].every((s) => !logged.includes(s)));
} catch (e) {
  failed++;
  console.log(`FAIL the script stopped: ${e.message}`);
} finally {
  must(await db.from("portal_events").delete().like("meta->>username", `${prefix}%`));
  if (clientId) {
    must(await db.from("portal_users").delete().eq("client_id", clientId));
    must(await db.from("clients").delete().eq("id", clientId));
  }
  const left = [
    must(await db.from("portal_events").select("id").like("meta->>username", `${prefix}%`)),
    must(await db.from("portal_users").select("id").like("username", `${prefix}%`)),
    must(await db.from("clients").select("id").eq("name", "ZZ auth check")),
  ].flat();
  check("test rows removed", left.length === 0, `${left.length} left`);
}
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
