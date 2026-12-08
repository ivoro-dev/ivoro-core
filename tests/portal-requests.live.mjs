// Checks the Milestone 3 routes of ../client_portal/docs/PORTAL-API.md against a running Core, the live database
// and the private storage bucket. Creates two clients with projects and sessions, then removes them and their files.
// Run with `npm run dev` up:
//   node --env-file=.env.local --conditions=react-server --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
//     --import ./tests/register.mjs tests/portal-requests.live.mjs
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
    client_id: client.id, username: `zz-${run}-${tag}`, passcode_hash: "x", display_name: `Person ${tag}` }).select().single());
  const token = randomBytes(16).toString("hex");
  await ok(db.from("portal_sessions").insert({
    portal_user_id: user.id, token_hash: hashToken(token), expires_at: new Date(Date.now() + 3600e3).toISOString() }));
  const project = await ok(db.from("projects").insert({ client_id: client.id, name: `Proj ${tag}` }).select().single());
  const need = await ok(db.from("needs").insert({ project_id: project.id, title: "Logo" }).select().single());
  const approval = await ok(db.from("approvals").insert({ project_id: project.id, title: "Homepage" }).select().single());
  return { client, token, project, need, approval };
}
const call = (method, path, token, body, secret = PORTAL_API_SECRET) =>
  fetch(BASE + path, {
    method,
    headers: { "x-portal-secret": secret, authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

try {
  const A = await setup("a");
  const B = await setup("b");
  const P = `/api/portal/projects/${A.project.id}`;

  let r = await call("GET", `${P}/needs`, A.token);
  let j = await r.json();
  check("needs: lists own", r.status === 200 && j.needs.length === 1 && j.needs[0].status === "open" && j.needs[0].files.length === 0);
  r = await call("GET", `${P}`, A.token);
  j = await r.json();
  check("counts: 1 pending approval, 1 open need", j.counts.pendingApprovals === 1 && j.counts.openNeeds === 1);
  r = await call("GET", `/api/portal/projects/${B.project.id}/needs`, A.token);
  check("needs of another client: 404", r.status === 404);
  r = await call("GET", `/api/portal/projects/${B.project.id}/approvals`, A.token);
  check("approvals of another client: 404", r.status === 404);
  r = await call("GET", `/api/portal/projects/${B.project.id}/files`, A.token);
  check("files of another client: 404", r.status === 404);

  // Upload
  const bytes = new Blob(["hello portal"], { type: "text/plain" });
  r = await call("POST", "/api/portal/files/upload-url", A.token, { projectId: A.project.id, needId: A.need.id, name: "my notes.txt", sizeBytes: bytes.size, mime: "text/plain" });
  const up = await r.json();
  check("upload-url: 200 with fileId, uploadUrl, token", r.status === 200 && up.fileId && up.uploadUrl && up.token);
  r = await call("POST", `/api/portal/files/${up.fileId}/complete`, A.token);
  check("complete before bytes: 409 not_uploaded", r.status === 409 && (await r.json()).error.code === "not_uploaded");
  r = await call("GET", `${P}/files`, A.token);
  check("pending file is not listed", (await r.json()).files.length === 0);
  r = await call("GET", `/api/portal/files/${up.fileId}/download`, A.token);
  check("pending file download: 404", r.status === 404);
  const put = await fetch(up.uploadUrl, { method: "PUT", body: bytes });
  check("browser PUT to the signed URL works", put.ok);
  r = await call("POST", `/api/portal/files/${up.fileId}/complete`, B.token);
  check("complete by another client: 404", r.status === 404);
  r = await call("POST", `/api/portal/files/${up.fileId}/complete`, A.token);
  j = await r.json();
  check("complete: file ready, linked to need", r.status === 200 && j.file.needId === A.need.id && j.file.uploadedBy === "client");
  r = await call("GET", `${P}/needs`, A.token);
  check("need now shows the file", (await r.json()).needs[0].files.length === 1);
  r = await call("GET", `/api/portal/files/${up.fileId}/download`, B.token);
  check("download by another client: 404 (no signed URL)", r.status === 404);
  r = await call("GET", `/api/portal/files/${up.fileId}/download`, A.token);
  j = await r.json();
  check("download: signed url, 5 minutes", r.status === 200 && j.url && Math.abs(new Date(j.expiresAt) - Date.now() - 300e3) < 15e3);
  const got = await fetch(j.url);
  check("signed url returns the bytes under the real name", (await got.text()) === "hello portal" && /my%20notes\.txt|my notes\.txt|my-notes\.txt/.test(got.headers.get("content-disposition") ?? j.url));

  r = await call("POST", "/api/portal/files/upload-url", A.token, { projectId: A.project.id, name: "big.bin", sizeBytes: 26_214_401, mime: "a/b" });
  check("26 MB + 1: 413 too_large", r.status === 413 && (await r.json()).error.code === "too_large");
  r = await call("POST", "/api/portal/files/upload-url", A.token, { projectId: B.project.id, name: "x", sizeBytes: 1, mime: "a/b" });
  check("upload into another client's project: 404", r.status === 404);
  r = await call("POST", "/api/portal/files/upload-url", A.token, { projectId: A.project.id, needId: B.need.id, name: "x", sizeBytes: 1, mime: "a/b" });
  check("upload to another client's need: 404", r.status === 404);
  r = await call("POST", "/api/portal/files/upload-url", A.token, "not json");
  check("bad body: 400", r.status === 400);

  // Needs
  r = await call("POST", `/api/portal/needs/${B.need.id}/sent`, A.token);
  check("mark another client's need sent: 404", r.status === 404);
  r = await call("POST", `/api/portal/needs/${A.need.id}/sent`, A.token);
  j = await r.json();
  check("mark sent: status sent", r.status === 200 && j.need.status === "sent");
  await ok(db.from("needs").update({ status: "done" }).eq("id", A.need.id));
  r = await call("POST", `/api/portal/needs/${A.need.id}/sent`, A.token);
  check("mark sent after done: 409 already_done", r.status === 409 && (await r.json()).error.code === "already_done");

  // Approvals
  r = await call("POST", `/api/portal/approvals/${A.approval.id}/decision`, A.token, { decision: "changes_requested", note: "" });
  check("changes without note: 400 note_required", r.status === 400 && (await r.json()).error.code === "note_required");
  r = await call("POST", `/api/portal/approvals/${B.approval.id}/decision`, A.token, { decision: "approved" });
  check("decide another client's approval: 404", r.status === 404);
  const [d1, d2] = await Promise.all([
    call("POST", `/api/portal/approvals/${A.approval.id}/decision`, A.token, { decision: "approved", note: "looks good" }),
    call("POST", `/api/portal/approvals/${A.approval.id}/decision`, A.token, { decision: "changes_requested", note: "no" }),
  ]);
  check("two decisions at once: exactly one 200 and one 409", [d1.status, d2.status].sort().join() === "200,409");
  r = await call("POST", `/api/portal/approvals/${A.approval.id}/decision`, A.token, { decision: "approved" });
  check("third try: 409 already_decided", r.status === 409 && (await r.json()).error.code === "already_decided");
  r = await call("GET", `${P}/approvals`, A.token);
  const a = (await r.json()).approvals[0];
  check("approval shows who and when", a.status !== "pending" && a.decidedBy === "Person a" && !!a.decidedAt);
  r = await call("GET", `${P}`, A.token);
  j = await r.json();
  check("counts drop to zero", j.counts.pendingApprovals === 0 && j.counts.openNeeds === 0);

  // Ivoro to client: a file Ivoro uploaded (as the admin app does) is listed and downloadable by that client only.
  const path = `client/${A.client.id}/project/${A.project.id}/zz-${run}-from-ivoro.txt`;
  const stored = await db.storage.from("portal-files").upload(path, new Blob(["from ivoro"]), { contentType: "text/plain" });
  check("admin-side upload to the bucket", !stored.error);
  const ivoroFile = await ok(db.from("files").insert({ project_id: A.project.id, uploaded_by: "ivoro", storage_path: path,
    name: "from-ivoro.txt", size_bytes: 10, mime: "text/plain", upload_status: "ready" }).select().single());
  r = await call("GET", `${P}/files`, A.token);
  j = await r.json();
  check("client lists the file from Ivoro", j.files.some((f) => f.id === ivoroFile.id && f.uploadedBy === "ivoro"));
  r = await call("GET", `/api/portal/files/${ivoroFile.id}/download`, A.token);
  j = await r.json();
  check("client downloads the file from Ivoro", r.status === 200 && (await (await fetch(j.url)).text()) === "from ivoro");
  r = await call("GET", `/api/portal/files/${ivoroFile.id}/download`, B.token);
  check("other client cannot download Ivoro's file: 404", r.status === 404);
  r = await call("POST", `/api/portal/files/${ivoroFile.id}/complete`, A.token);
  check("client cannot complete Ivoro's file: 404", r.status === 404);

  r = await call("GET", `${P}/needs`, A.token, null, "wrong");
  check("bad secret: 401", r.status === 401);

  // Activity view: one event per real action, none for the refused ones, none for the other client.
  const evA = await ok(db.from("portal_events").select("type, meta, portal_user_id").eq("client_id", A.client.id).in("type", ["need_sent", "approval_decided", "file_uploaded"]));
  const count = (t) => evA.filter((e) => e.type === t).length;
  check("events: one need_sent, one approval_decided, one file_uploaded", count("need_sent") === 1 && count("approval_decided") === 1 && count("file_uploaded") === 1);
  check("events: carry the user and a title or name", evA.every((e) => e.portal_user_id && (e.meta.title || e.meta.name)));
  const evB = await ok(db.from("portal_events").select("id").eq("client_id", B.client.id).in("type", ["need_sent", "approval_decided", "file_uploaded"]));
  check("events: none for the other client", evB.length === 0);
} finally {
  if (made.length) {
    const projects = await ok(db.from("projects").select("id").in("client_id", made));
    const files = projects.length ? await ok(db.from("files").select("storage_path").in("project_id", projects.map((p) => p.id))) : [];
    if (files.length) await db.storage.from("portal-files").remove(files.map((f) => f.storage_path));
    // Projects first: deleting a login that decided an approval is refused by the "decision is final" trigger.
    await db.from("projects").delete().in("client_id", made);
    await db.from("portal_users").delete().in("client_id", made);
    await db.from("clients").delete().in("id", made);
  }
}
process.exit(failed ? 1 : 0);
