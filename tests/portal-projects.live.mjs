// Checks the Milestone 2 routes of ../client_portal/docs/PORTAL-API.md against a running Core and the live database.
// Creates two clients with projects, logins and sessions, then removes them. Run with `npm run dev` up:
//   node --env-file=.env.local --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
//     --import ./tests/register.mjs tests/portal-projects.live.mjs
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { hashToken } from "../src/features/portal/auth.ts";

const BASE = process.env.CORE_URL ?? "http://localhost:3000";
const { SUPABASE_URL, SUPABASE_SECRET_KEY, PORTAL_API_SECRET } = process.env;
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const run = randomBytes(4).toString("hex");
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };
const ok = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

const made = [];
async function setup(tag) {
  const client = await ok(db.from("clients").insert({ name: `zz-check-${run}-${tag}` }).select().single());
  made.push(client.id);
  const user = await ok(db.from("portal_users").insert({
    client_id: client.id, username: `zz-${run}-${tag}`, passcode_hash: "x", display_name: tag }).select().single());
  const token = randomBytes(16).toString("hex");
  await ok(db.from("portal_sessions").insert({
    portal_user_id: user.id, token_hash: hashToken(token), expires_at: new Date(Date.now() + 3600e3).toISOString() }));
  const project = await ok(db.from("projects").insert({ client_id: client.id, name: `Proj ${tag}` }).select().single());
  await ok(db.from("milestones").insert([
    { project_id: project.id, position: 1, title: "One", status: "approved", amount_cents: 500 },
    { project_id: project.id, position: 2, title: "Two", status: "planned", amount_cents: 700 }]));
  await ok(db.from("updates").insert([
    { project_id: project.id, body: "live", published_at: new Date().toISOString() },
    { project_id: project.id, body: "secret draft" }]));
  return { client, token, project };
}
const get = (path, token, secret = PORTAL_API_SECRET) =>
  fetch(BASE + path, { headers: { "x-portal-secret": secret, authorization: `Bearer ${token}` } });

try {
  const A = await setup("a");
  const B = await setup("b");
  const base = `/api/portal/projects`;

  let r = await get(base, A.token);
  const list = await r.json();
  check("list: own project only", r.status === 200 && list.projects.length === 1 && list.projects[0].id === A.project.id);

  r = await get(`${base}/${A.project.id}`, A.token);
  const detail = await r.json();
  check("detail: current milestone is Two", r.status === 200 && detail.currentMilestone?.title === "Two");
  check("detail: latest update is the published one", detail.latestUpdate?.body === "live");
  check("detail: counts are zero", detail.counts.pendingApprovals === 0 && detail.counts.openNeeds === 0);

  r = await get(`${base}/${A.project.id}/milestones`, A.token);
  const ms = (await r.json()).milestones;
  check("milestones: ordered, cents", ms.length === 2 && ms[0].title === "One" && ms[1].amountCents === 700);

  r = await get(`${base}/${A.project.id}/updates`, A.token);
  const ups = (await r.json()).updates;
  check("updates: drafts hidden", ups.length === 1 && ups[0].body === "live");

  for (const suffix of ["", "/milestones", "/updates"]) {
    r = await get(`${base}/${B.project.id}${suffix}`, A.token);
    check(`other client's project${suffix || " detail"}: 404`, r.status === 404 && (await r.json()).error.code === "not_found");
  }
  r = await get(`${base}/not-an-id`, A.token);
  check("malformed id: 404", r.status === 404);
  r = await get(base, A.token, "wrong");
  check("bad secret: 401", r.status === 401);
  r = await get(base, "nope");
  check("bad token: 401", r.status === 401);
} finally {
  // A client with logins or a project can't be deleted: remove those first (sessions, milestones, updates cascade).
  if (made.length) {
    await db.from("portal_users").delete().in("client_id", made);
    await db.from("projects").delete().in("client_id", made);
    await db.from("clients").delete().in("id", made);
  }
}
process.exit(failed ? 1 : 0);
