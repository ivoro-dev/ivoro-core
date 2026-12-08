import assert from "node:assert/strict";
import { test } from "node:test";
import type { PortalSession } from "./guard";
import type { ProjectReader } from "./project-reader";
import type { ProjectRow } from "./project-shapes";
import type { RequestEvent, RequestStore } from "./request-store";
import type { ApprovalRow, FileRow, NeedRow } from "./request-shapes";
import { completeUpload, decideApproval, downloadFile, getApprovals, getFiles, getNeeds, markNeedSent, startUpload } from "./requests";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [P1, P2, N1, N2, A1, A2, F1, F2, F3] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id);
const stamps = { created_at: "2026-12-01T00:00:00Z", updated_at: "" };

const projects = [{ id: P1, client_id: "c1" }, { id: P2, client_id: "c2" }] as ProjectRow[];
const reader = {
  async projectForClient(clientId: string, pid?: string) {
    return projects.find((p) => p.client_id === clientId && (!pid || p.id === pid)) ?? null;
  },
} as ProjectReader;

const file = (fid: string, project_id: string, over: Partial<FileRow> = {}): FileRow => ({
  ...stamps, id: fid, project_id, need_id: null, approval_id: null, uploaded_by: "client",
  storage_path: `client/x/${fid}-a.pdf`, name: "a.pdf", size_bytes: 10, mime: "application/pdf", upload_status: "ready", ...over,
});
const need = (nid: string, project_id: string, status: NeedRow["status"] = "open"): NeedRow => ({
  ...stamps, id: nid, project_id, title: "T", details: null, status, due_on: null,
});
const approval = (aid: string, project_id: string, over: Partial<ApprovalRow> = {}): ApprovalRow => ({
  ...stamps, id: aid, project_id, milestone_id: null, title: "A", details: null, link_url: null, status: "pending",
  client_note: null, decided_at: null, decided_by: null, decider: null, ...over,
});

function makeStore() {
  const db = {
    needs: [need(N1, P1), need(N2, P2)],
    approvals: [approval(A1, P1), approval(A2, P2)],
    files: [file(F1, P1, { need_id: N1 }), file(F2, P1, { upload_status: "pending" }), file(F3, P2)],
    uploaded: new Set<string>(),
    signedFail: false,
    events: [] as RequestEvent[],
    logFails: false,
  };
  const clientOf = (pid: string) => projects.find((p) => p.id === pid)!.client_id;
  const store: RequestStore = {
    async logEvent(e) {
      if (db.logFails) throw new Error("db down");
      db.events.push(e);
    },
    async openCounts(pid) {
      return {
        pendingApprovals: db.approvals.filter((a) => a.project_id === pid && a.status === "pending").length,
        openNeeds: db.needs.filter((n) => n.project_id === pid && n.status === "open").length,
      };
    },
    async needs(pid) { return db.needs.filter((n) => n.project_id === pid); },
    async ownNeed(c, nid) { return db.needs.find((n) => n.id === nid && clientOf(n.project_id) === c) ?? null; },
    async markNeedSent(nid) {
      const n = db.needs.find((x) => x.id === nid && x.status === "open");
      if (n) n.status = "sent";
      return n ?? null;
    },
    async approvals(pid) { return db.approvals.filter((a) => a.project_id === pid); },
    async ownApproval(c, aid) { return db.approvals.find((a) => a.id === aid && clientOf(a.project_id) === c) ?? null; },
    async decide(aid, status, note) {
      const a = db.approvals.find((x) => x.id === aid && x.status === "pending");
      if (a) Object.assign(a, { status, client_note: note, decided_at: "2026-12-07T00:00:00Z", decider: { display_name: "Sam" } });
      return a ?? null;
    },
    async readyFiles(pid) { return db.files.filter((f) => f.project_id === pid && f.upload_status === "ready"); },
    async ownFile(c, fid) { return db.files.find((f) => f.id === fid && clientOf(f.project_id) === c) ?? null; },
    async needInProject(pid, nid) { return db.needs.some((n) => n.id === nid && n.project_id === pid); },
    async insertFile(f) { db.files.push(file(f.id, f.project_id, { ...f, upload_status: "pending" })); },
    async deleteFile(fid) { db.files = db.files.filter((f) => f.id !== fid); },
    async signedUpload(path) { return db.signedFail ? null : { url: `https://s/up/${path}`, token: "tok" }; },
    async objectExists(path) { return db.uploaded.has(path); },
    async markFileReady(fid) {
      const f = db.files.find((x) => x.id === fid);
      if (f) f.upload_status = "ready";
      return f ?? null;
    },
    async signedDownload(path, name) { return `https://s/down/${path}?download=${name}`; },
  };
  return { db, store };
}

const session = (clientId: string): PortalSession => ({
  sessionId: "s", user: { id: "u1", username: "u", displayName: "Sam", mustChangePasscode: false },
  client: { id: clientId, name: "N", company: null, isDemo: false },
});
const code = async (r: Response) => ({ status: r.status, code: (await r.json()).error?.code });

test("needs list carries ready files only; other client's project is 404", async () => {
  const { store } = makeStore();
  const body = await (await getNeeds(session("c1"), P1, { store, reader })).json();
  assert.equal(body.needs.length, 1);
  assert.deepEqual(body.needs[0].files.map((f: { id: string }) => f.id), [F1]);
  assert.equal((await getNeeds(session("c1"), P2, { store, reader })).status, 404);
  assert.equal((await getNeeds(session("c1"), "nope", { store, reader })).status, 404);
});

test("mark sent: open -> sent, repeat is fine, done is 409, other client's need is 404", async () => {
  const { db, store } = makeStore();
  const first = await markNeedSent(session("c1"), N1, { store });
  assert.equal((await first.json()).need.status, "sent");
  assert.equal((await markNeedSent(session("c1"), N1, { store })).status, 200);
  db.needs[0].status = "done";
  assert.deepEqual(await code(await markNeedSent(session("c1"), N1, { store })), { status: 409, code: "already_done" });
  assert.equal((await markNeedSent(session("c1"), N2, { store })).status, 404);
});

test("approvals: decision stores who and when, and is final (409)", async () => {
  const { store } = makeStore();
  const r = await decideApproval(session("c1"), A1, { decision: "approved" }, { store });
  const body = await r.json();
  assert.equal(body.approval.status, "approved");
  assert.equal(body.approval.decidedBy, "Sam");
  assert.deepEqual(await code(await decideApproval(session("c1"), A1, { decision: "changes_requested", note: "x" }, { store })), {
    status: 409, code: "already_decided",
  });
});

test("approvals: changes need a note, bad input is 400, other client's approval is 404", async () => {
  const { store } = makeStore();
  assert.deepEqual(await code(await decideApproval(session("c1"), A1, { decision: "changes_requested", note: "  " }, { store })), {
    status: 400, code: "note_required",
  });
  assert.equal((await decideApproval(session("c1"), A1, { decision: "maybe" }, { store })).status, 400);
  assert.equal((await decideApproval(session("c1"), A1, { decision: "approved", note: 5 }, { store })).status, 400);
  assert.equal((await decideApproval(session("c1"), A2, { decision: "approved" }, { store })).status, 404);
  const ok = await decideApproval(session("c1"), A1, { decision: "changes_requested", note: " fix logo " }, { store });
  assert.equal((await ok.json()).approval.clientNote, "fix logo");
});

test("approvals list shows the attached file", async () => {
  const { db, store } = makeStore();
  db.files[0].need_id = null;
  db.files[0].approval_id = A1;
  const body = await (await getApprovals(session("c1"), P1, { store, reader })).json();
  assert.equal(body.approvals[0].file.id, F1);
});

test("files list: ready only, own project only", async () => {
  const { store } = makeStore();
  const body = await (await getFiles(session("c1"), P1, { store, reader })).json();
  assert.deepEqual(body.files.map((f: { id: string }) => f.id), [F1]);
  assert.equal((await getFiles(session("c1"), P2, { store, reader })).status, 404);
});

test("upload-url: too large is 413, bad input 400, foreign project or need 404", async () => {
  const { store } = makeStore();
  const ok = { projectId: P1, name: "a b.pdf", sizeBytes: 100, mime: "application/pdf" };
  assert.deepEqual(await code(await startUpload(session("c1"), { ...ok, sizeBytes: 26_214_401 }, { store, reader })), { status: 413, code: "too_large" });
  assert.equal((await startUpload(session("c1"), { ...ok, sizeBytes: 0 }, { store, reader })).status, 400);
  assert.equal((await startUpload(session("c1"), { ...ok, sizeBytes: 1.5 }, { store, reader })).status, 400);
  assert.equal((await startUpload(session("c1"), { ...ok, name: "" }, { store, reader })).status, 400);
  assert.equal((await startUpload(session("c1"), { ...ok, projectId: P2 }, { store, reader })).status, 404);
  assert.equal((await startUpload(session("c1"), { ...ok, needId: N2 }, { store, reader })).status, 404);
  assert.equal((await startUpload(session("c1"), { ...ok, sizeBytes: 26_214_400 }, { store, reader })).status, 200);
});

test("upload then complete: not_uploaded until the bytes arrive; path stays inside the client's folder", async () => {
  const { db, store } = makeStore();
  const r = await startUpload(session("c1"), { projectId: P1, needId: N1, name: "../x y.pdf", sizeBytes: 5, mime: "a/b" }, { store, reader });
  const { fileId, uploadUrl, token } = await r.json();
  assert.equal(token, "tok");
  const row = db.files.find((f) => f.id === fileId)!;
  assert.equal(row.uploaded_by, "client");
  assert.equal(row.upload_status, "pending");
  assert.ok(row.storage_path.startsWith(`client/c1/project/${P1}/${fileId}-`));
  assert.ok(uploadUrl.includes(row.storage_path));
  assert.deepEqual(await code(await completeUpload(session("c1"), fileId, { store })), { status: 409, code: "not_uploaded" });
  db.uploaded.add(row.storage_path);
  const done = await completeUpload(session("c1"), fileId, { store });
  assert.equal((await done.json()).file.needId, N1);
  assert.equal(row.upload_status, "ready");
  assert.equal((await completeUpload(session("c1"), fileId, { store })).status, 200);
  assert.equal((await completeUpload(session("c2"), fileId, { store })).status, 404);
});

test("a failed signed URL removes the pending row", async () => {
  const { db, store } = makeStore();
  db.signedFail = true;
  const before = db.files.length;
  await assert.rejects(startUpload(session("c1"), { projectId: P1, name: "a", sizeBytes: 1, mime: "a/b" }, { store, reader }));
  assert.equal(db.files.length, before);
});

test("complete refuses Ivoro's files; download: own ready only, 5-minute link", async () => {
  const { db, store } = makeStore();
  db.files[0].uploaded_by = "ivoro";
  assert.equal((await completeUpload(session("c1"), F1, { store })).status, 404);
  const now = () => new Date("2026-12-07T10:00:00Z");
  const r = await downloadFile(session("c1"), F1, { store, now });
  const body = await r.json();
  assert.equal(body.expiresAt, "2026-12-07T10:05:00.000Z");
  assert.ok(body.url.includes("download=a.pdf"));
  assert.equal((await downloadFile(session("c1"), F2, { store })).status, 404);
  assert.equal((await downloadFile(session("c1"), F3, { store })).status, 404);
  assert.equal((await downloadFile(session("c1"), "bad", { store })).status, 404);
});

test("sent, decision and finished upload are logged once, with who and what", async () => {
  const { db, store } = makeStore();
  await markNeedSent(session("c1"), N1, { store });
  await markNeedSent(session("c1"), N1, { store });
  await decideApproval(session("c1"), A1, { decision: "changes_requested", note: "x" }, { store });
  await decideApproval(session("c1"), A1, { decision: "approved" }, { store });
  const up = await (await startUpload(session("c1"), { projectId: P1, name: "b.pdf", sizeBytes: 5, mime: "application/pdf" }, { store, reader })).json();
  await completeUpload(session("c1"), up.fileId, { store });
  db.uploaded.add(db.files.find((f) => f.id === up.fileId)!.storage_path);
  await completeUpload(session("c1"), up.fileId, { store });
  await completeUpload(session("c1"), up.fileId, { store });
  assert.deepEqual(db.events.map((e) => [e.type, e.client_id, e.portal_user_id]), [
    ["need_sent", "c1", "u1"],
    ["approval_decided", "c1", "u1"],
    ["file_uploaded", "c1", "u1"],
  ]);
  assert.equal(db.events[1].meta.decision, "changes_requested");
});

test("a failed log write does not fail the client's action", async (t) => {
  t.mock.method(console, "error", () => {});
  const { db, store } = makeStore();
  db.logFails = true;
  assert.equal((await markNeedSent(session("c1"), N1, { store })).status, 200);
});
