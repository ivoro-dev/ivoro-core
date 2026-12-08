import "server-only";
import { randomUUID } from "node:crypto";
import { MAX_FILE_BYTES, storagePath } from "@/features/clients/files";
import { portalError } from "./errors";
import type { PortalSession } from "./guard";
import { supabaseProjectReader, type ProjectReader } from "./project-reader";
import { supabaseRequestStore, type RequestEvent, type RequestStore } from "./request-store";
import { toApproval, toFile, toNeed } from "./request-shapes";

// Needs, approvals and files for the portal (PORTAL-API.md, Milestone 3). The route has already checked the session.
// Every lookup is scoped to session.client.id; another client's record answers 404, the same as a missing one.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const DOWNLOAD_SECONDS = 300;
const MAX_NOTE = 2000;

const notFound = (what: string) => portalError(404, "not_found", `We could not find that ${what}.`);
const badRequest = () => portalError(400, "bad_request", "Something in that form was missing or not valid.");

type Deps = { store?: RequestStore; reader?: ProjectReader; now?: () => Date };

/** The Activity view is a nicety: if logging fails, the client's action still stands. */
async function record(store: RequestStore, session: PortalSession, type: RequestEvent["type"], meta: Record<string, string>) {
  try {
    await store.logEvent({ type, portal_user_id: session.user.id, client_id: session.client.id, meta });
  } catch (e) {
    console.error("[api/portal] event not logged", e);
  }
}

async function ownProject(session: PortalSession, id: string, reader: ProjectReader) {
  return UUID.test(id) ? reader.projectForClient(session.client.id, id) : null;
}

export async function getNeeds(session: PortalSession, projectId: string, { store = supabaseRequestStore, reader = supabaseProjectReader }: Deps = {}) {
  const project = await ownProject(session, projectId, reader);
  if (!project) return notFound("project");
  const [needs, files] = await Promise.all([store.needs(project.id), store.readyFiles(project.id)]);
  return Response.json({ needs: needs.map((n) => toNeed(n, files)) });
}

export async function markNeedSent(session: PortalSession, id: string, { store = supabaseRequestStore }: Deps = {}) {
  const need = UUID.test(id) ? await store.ownNeed(session.client.id, id) : null;
  if (!need) return notFound("request");
  const done = () => portalError(409, "already_done", "Ivoro has already marked this as done.");
  if (need.status === "done") return done();
  // Already sent is fine: a second tap or a second tab gets the same answer.
  const wasOpen = need.status === "open";
  const updated = wasOpen ? await store.markNeedSent(need.id) : need;
  // Lost a race with the admin marking it done.
  if (!updated) return done();
  if (wasOpen) await record(store, session, "need_sent", { title: need.title.slice(0, 200) });
  return Response.json({ need: toNeed(updated, await store.readyFiles(updated.project_id)) });
}

export async function getApprovals(session: PortalSession, projectId: string, { store = supabaseRequestStore, reader = supabaseProjectReader }: Deps = {}) {
  const project = await ownProject(session, projectId, reader);
  if (!project) return notFound("project");
  const [approvals, files] = await Promise.all([store.approvals(project.id), store.readyFiles(project.id)]);
  return Response.json({ approvals: approvals.map((a) => toApproval(a, files)) });
}

export async function decideApproval(
  session: PortalSession,
  id: string,
  body: Record<string, unknown>,
  { store = supabaseRequestStore }: Deps = {},
) {
  const decision = body.decision;
  const rawNote = body.note ?? "";
  if ((decision !== "approved" && decision !== "changes_requested") || typeof rawNote !== "string" || rawNote.length > MAX_NOTE) {
    return badRequest();
  }
  const note = rawNote.trim();
  if (decision === "changes_requested" && !note) {
    return portalError(400, "note_required", "Please tell us what you would like changed.");
  }
  const approval = UUID.test(id) ? await store.ownApproval(session.client.id, id) : null;
  if (!approval) return notFound("approval");
  const decided = () => portalError(409, "already_decided", "This has already been decided and can't be changed.");
  if (approval.status !== "pending") return decided();
  // One statement that only matches while pending, so two people deciding at once: the second gets 409.
  const saved = await store.decide(approval.id, decision, note || null, session.user.id);
  if (!saved) return decided();
  await record(store, session, "approval_decided", { title: approval.title.slice(0, 200), decision });
  return Response.json({ approval: toApproval(saved, await store.readyFiles(saved.project_id)) });
}

export async function getFiles(session: PortalSession, projectId: string, { store = supabaseRequestStore, reader = supabaseProjectReader }: Deps = {}) {
  const project = await ownProject(session, projectId, reader);
  if (!project) return notFound("project");
  return Response.json({ files: (await store.readyFiles(project.id)).map(toFile) });
}

export async function startUpload(
  session: PortalSession,
  body: Record<string, unknown>,
  { store = supabaseRequestStore, reader = supabaseProjectReader }: Deps = {},
) {
  const { projectId, needId, name, sizeBytes, mime } = body;
  if (typeof projectId !== "string" || typeof name !== "string" || typeof mime !== "string") return badRequest();
  if (needId != null && typeof needId !== "string") return badRequest();
  if (!name.trim() || name.length > 200 || mime.length > 200) return badRequest();
  if (typeof sizeBytes !== "number" || !Number.isInteger(sizeBytes) || sizeBytes <= 0) return badRequest();
  if (sizeBytes > MAX_FILE_BYTES) return portalError(413, "too_large", "That file is over 25 MB. Please send a smaller one.");

  const project = await ownProject(session, projectId, reader);
  if (!project) return notFound("project");
  if (needId && !(UUID.test(needId) && (await store.needInProject(project.id, needId)))) return notFound("request");

  const fileId = randomUUID();
  const path = storagePath(session.client.id, project.id, fileId, name.trim());
  await store.insertFile({
    id: fileId,
    project_id: project.id,
    need_id: needId || null,
    storage_path: path,
    name: name.trim(),
    size_bytes: sizeBytes,
    mime: mime.trim() || "application/octet-stream",
  });
  const signed = await store.signedUpload(path);
  if (!signed) {
    await store.deleteFile(fileId);
    throw new Error("Could not create a signed upload URL.");
  }
  return Response.json({ fileId, uploadUrl: signed.url, token: signed.token });
}

export async function completeUpload(session: PortalSession, id: string, { store = supabaseRequestStore }: Deps = {}) {
  const file = UUID.test(id) ? await store.ownFile(session.client.id, id) : null;
  // A client can only finish their own uploads; Ivoro's files are not theirs to touch.
  if (!file || file.uploaded_by !== "client") return notFound("file");
  if (file.upload_status === "ready") return Response.json({ file: toFile(file) });
  if (!(await store.objectExists(file.storage_path))) {
    return portalError(409, "not_uploaded", "The file did not arrive. Please try uploading it again.");
  }
  const ready = await store.markFileReady(file.id);
  if (!ready) return notFound("file");
  await record(store, session, "file_uploaded", { name: ready.name.slice(0, 200) });
  return Response.json({ file: toFile(ready) });
}

export async function downloadFile(session: PortalSession, id: string, { store = supabaseRequestStore, now = () => new Date() }: Deps = {}) {
  const file = UUID.test(id) ? await store.ownFile(session.client.id, id) : null;
  if (!file || file.upload_status !== "ready") return notFound("file");
  const url = await store.signedDownload(file.storage_path, file.name, DOWNLOAD_SECONDS);
  if (!url) throw new Error("Could not create a signed download URL.");
  return Response.json({ url, expiresAt: new Date(now().getTime() + DOWNLOAD_SECONDS * 1000).toISOString() });
}
