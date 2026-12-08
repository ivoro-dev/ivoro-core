// Checks the demo client's sample data against the live database rules and /api/portal/me. Needs `npm run dev` up and
// no demo client yet (run it before creating the real one, or it stops). Removes everything it makes.
//   node --env-file=.env.local --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
//     --import ./tests/register.mjs tests/demo.live.mjs
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { hashToken } from "../src/features/portal/auth.ts";
import { fillProject } from "../src/features/clients/demo-seed.ts";
import { demoContent } from "../src/features/clients/demo-data.ts";

const BASE = process.env.CORE_URL ?? "http://localhost:3000";
const { SUPABASE_URL, SUPABASE_SECRET_KEY, PORTAL_API_SECRET } = process.env;
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };
const ok = async (q) => { const { data, error } = await q; if (error) throw new Error(error.message); return data; };

if ((await ok(db.from("clients").select("id").eq("is_demo", true))).length) {
  console.log("A demo client already exists: stopping so it is not touched.");
  process.exit(0);
}
let clientId;
try {
  const c = demoContent();
  const client = await ok(db.from("clients").insert(c.client).select().single());
  clientId = client.id;
  check("demo client inserted, flagged", client.is_demo === true);
  const second = await db.from("clients").insert({ name: "zz second demo", is_demo: true });
  check("a second demo client is refused", !!second.error);
  const real = await ok(db.from("clients").insert({ name: "zz-check-real" }).select().single());
  check("normal clients default to not demo", real.is_demo === false);
  await db.from("clients").delete().eq("id", real.id);

  await fillProject(db, clientId);
  await fillProject(db, clientId); // reset path: clears and refills
  const project = await ok(db.from("projects").select("id").eq("client_id", clientId));
  check("reset leaves exactly one project", project.length === 1);
  const pid = project[0].id;
  const count = async (t) => (await ok(db.from(t).select("id").eq("project_id", pid))).length;
  check("3 milestones, 2 updates, 2 needs, 2 approvals", (await count("milestones")) === 3 && (await count("updates")) === 2 && (await count("needs")) === 2 && (await count("approvals")) === 2);

  const user = await ok(db.from("portal_users").insert({ client_id: clientId, username: `zz-demo-${randomBytes(3).toString("hex")}`, passcode_hash: "x", display_name: "Demo" }).select().single());
  const token = randomBytes(16).toString("hex");
  await ok(db.from("portal_sessions").insert({ portal_user_id: user.id, token_hash: hashToken(token), expires_at: new Date(Date.now() + 3600e3).toISOString() }));
  const h = { "x-portal-secret": PORTAL_API_SECRET, authorization: `Bearer ${token}` };
  const me = await (await fetch(`${BASE}/api/portal/me`, { headers: h })).json();
  check("/me says isDemo: true", me.client.isDemo === true);
  const proj = await (await fetch(`${BASE}/api/portal/projects`, { headers: h })).json();
  check("portal sees the demo project", proj.projects?.[0]?.id === pid);
  const detail = await (await fetch(`${BASE}/api/portal/projects/${pid}`, { headers: h })).json();
  const counts = detail.counts;
  check("1 pending approval and 1 open need", counts.pendingApprovals === 1 && counts.openNeeds === 1);
} finally {
  if (clientId) {
    await db.from("projects").delete().eq("client_id", clientId);
    await db.from("portal_users").delete().eq("client_id", clientId);
    await db.from("clients").delete().eq("id", clientId);
    const left = await ok(db.from("clients").select("id").eq("is_demo", true));
    check("test rows removed", left.length === 0);
  }
}
process.exit(failed ? 1 : 0);
