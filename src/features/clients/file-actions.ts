"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { crmDb, dbErrorMessage } from "@/features/crm/db";
import { BUCKET, MAX_FILE_BYTES, storagePath } from "./files";

// Shared project files, admin side. crmDb() checks the admin session on every call. The bytes go from the
// browser straight to the private bucket through a signed upload URL (a server action body is too small for
// 25 MB); these actions only create the row, confirm the upload and hand out download links.

export type StartUploadInput = {
  name: string;
  sizeBytes: number;
  mime: string;
  /** Optional: attach to a need or an approval of this project (never both). */
  needId?: string | null;
  approvalId?: string | null;
};

export type StartUploadResult =
  | { ok: true; fileId: string; uploadUrl: string }
  | { ok: false; error: string };

const UUID = /^[0-9a-f-]{36}$/i;

/** The project must belong to the client in the URL, so a path never mixes two clients. */
async function projectOf(clientId: string, projectId: string) {
  const db = await crmDb();
  if (!UUID.test(clientId) || !UUID.test(projectId)) return null;
  const { data } = await db.from("projects").select("id").eq("id", projectId).eq("client_id", clientId).maybeSingle();
  return data ? db : null;
}

export async function startUpload(clientId: string, projectId: string, input: StartUploadInput): Promise<StartUploadResult> {
  const db = await projectOf(clientId, projectId);
  if (!db) return { ok: false, error: "Project not found." };

  const name = String(input.name ?? "").trim().slice(0, 200);
  if (!name) return { ok: false, error: "The file has no name." };
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) return { ok: false, error: "The file is empty." };
  if (input.sizeBytes > MAX_FILE_BYTES) return { ok: false, error: "That file is over 25 MB." };
  if (input.needId && input.approvalId) return { ok: false, error: "Attach a file to a request or an approval, not both." };

  for (const [table, id] of [
    ["needs", input.needId],
    ["approvals", input.approvalId],
  ] as const) {
    if (!id) continue;
    if (!UUID.test(id)) return { ok: false, error: "Pick a request or approval of this project." };
    const { data } = await db.from(table).select("id").eq("id", id).eq("project_id", projectId).maybeSingle();
    if (!data) return { ok: false, error: "Pick a request or approval of this project." };
  }

  const fileId = randomUUID();
  const path = storagePath(clientId, projectId, fileId, name);
  const { error } = await db.from("files").insert({
    id: fileId,
    project_id: projectId,
    need_id: input.needId || null,
    approval_id: input.approvalId || null,
    uploaded_by: "ivoro",
    storage_path: path,
    name,
    size_bytes: input.sizeBytes,
    mime: String(input.mime || "application/octet-stream").slice(0, 200),
  });
  if (error) return { ok: false, error: dbErrorMessage(error) };

  const signed = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    await db.from("files").delete().eq("id", fileId);
    return { ok: false, error: "Could not start the upload. Try again." };
  }
  return { ok: true, fileId, uploadUrl: signed.data.signedUrl };
}

/** Marks the file ready only if the bytes are really in the bucket. */
export async function completeUpload(clientId: string, projectId: string, fileId: string): Promise<{ ok: boolean; error?: string }> {
  const db = await projectOf(clientId, projectId);
  if (!db || !UUID.test(fileId)) return { ok: false, error: "File not found." };
  const { data: file } = await db
    .from("files")
    .select("id, storage_path")
    .eq("id", fileId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!file) return { ok: false, error: "File not found." };

  const dir = file.storage_path.slice(0, file.storage_path.lastIndexOf("/"));
  const base = file.storage_path.slice(file.storage_path.lastIndexOf("/") + 1);
  const { data: found, error } = await db.storage.from(BUCKET).list(dir, { search: base, limit: 5 });
  if (error || !found?.some((o) => o.name === base)) return { ok: false, error: "The upload did not arrive. Try again." };

  const { error: upErr } = await db.from("files").update({ upload_status: "ready" }).eq("id", fileId);
  if (upErr) return { ok: false, error: dbErrorMessage(upErr) };
  refresh();
  return { ok: true };
}

/** A short-lived link (5 minutes) that downloads the file under its real name. */
export async function getDownloadUrl(projectId: string, fileId: string): Promise<{ url?: string; error?: string }> {
  const db = await crmDb();
  if (!UUID.test(projectId) || !UUID.test(fileId)) return { error: "File not found." };
  const { data: file } = await db
    .from("files")
    .select("storage_path, name, upload_status")
    .eq("id", fileId)
    .eq("project_id", projectId)
    .maybeSingle();
  if (!file || file.upload_status !== "ready") return { error: "File not found." };
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(file.storage_path, 300, { download: file.name });
  if (error || !data) return { error: "Could not make a download link." };
  return { url: data.signedUrl };
}

/** Deletes one of Ivoro's own uploads: the stored bytes first, then the row. The client's files stay. */
export async function deleteFile(projectId: string, fileId: string) {
  const db = await crmDb();
  const { data: file, error } = await db
    .from("files")
    .select("id, storage_path")
    .eq("id", fileId)
    .eq("project_id", projectId)
    .eq("uploaded_by", "ivoro")
    .maybeSingle();
  if (error) throw new Error(dbErrorMessage(error));
  if (!file) return;
  const removed = await db.storage.from(BUCKET).remove([file.storage_path]);
  if (removed.error) throw new Error(`Could not remove the stored file: ${removed.error.message}`);
  const { error: delErr } = await db.from("files").delete().eq("id", fileId).eq("project_id", projectId);
  if (delErr) throw new Error(dbErrorMessage(delErr));
  refresh();
}
