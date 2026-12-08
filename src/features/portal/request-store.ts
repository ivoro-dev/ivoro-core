import "server-only";
import { getSupabase } from "@/lib/supabase";
import { BUCKET } from "@/features/clients/files";
import type { ApprovalRow, FileRow, NeedRow } from "./request-shapes";

// The database and storage calls behind needs, approvals and files. An interface so tests can stand in for it.
// "own" lookups are scoped to the client through the project, so another client's id is simply not found.

export type NewFile = {
  id: string;
  project_id: string;
  need_id: string | null;
  storage_path: string;
  name: string;
  size_bytes: number;
  mime: string;
};

export type RequestEvent = {
  type: "approval_decided" | "file_uploaded" | "need_sent";
  portal_user_id: string;
  client_id: string;
  meta: Record<string, string>;
};

export type RequestStore = {
  /** For the Activity view. Callers treat a failure as non-fatal. */
  logEvent(event: RequestEvent): Promise<void>;
  openCounts(projectId: string): Promise<{ pendingApprovals: number; openNeeds: number }>;
  needs(projectId: string): Promise<NeedRow[]>;
  ownNeed(clientId: string, id: string): Promise<NeedRow | null>;
  /** open -> sent. Null if the need was not open at that moment. */
  markNeedSent(id: string): Promise<NeedRow | null>;
  approvals(projectId: string): Promise<ApprovalRow[]>;
  ownApproval(clientId: string, id: string): Promise<ApprovalRow | null>;
  /** pending -> decided, in one statement. Null if it was not pending at that moment. */
  decide(id: string, status: "approved" | "changes_requested", note: string | null, userId: string): Promise<ApprovalRow | null>;
  /** Ready files only. */
  readyFiles(projectId: string): Promise<FileRow[]>;
  ownFile(clientId: string, id: string): Promise<FileRow | null>;
  needInProject(projectId: string, needId: string): Promise<boolean>;
  insertFile(file: NewFile): Promise<void>;
  deleteFile(id: string): Promise<void>;
  signedUpload(path: string): Promise<{ url: string; token: string } | null>;
  objectExists(path: string): Promise<boolean>;
  markFileReady(id: string): Promise<FileRow | null>;
  signedDownload(path: string, name: string, seconds: number): Promise<string | null>;
};

function ok<T>(data: T, error: { message: string } | null, what: string): T {
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
  return data;
}

const APPROVAL = "*, decider:portal_users(display_name)";

export const supabaseRequestStore: RequestStore = {
  async logEvent(event) {
    const { error } = await getSupabase().from("portal_events").insert(event);
    if (error) throw new Error(`Could not log the portal event: ${error.message}`);
  },
  async openCounts(projectId) {
    const db = getSupabase();
    const [a, n] = await Promise.all([
      db.from("approvals").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "pending"),
      db.from("needs").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "open"),
    ]);
    return { pendingApprovals: ok(a.count, a.error, "count approvals") ?? 0, openNeeds: ok(n.count, n.error, "count needs") ?? 0 };
  },
  async needs(projectId) {
    const { data, error } = await getSupabase().from("needs").select("*").eq("project_id", projectId).order("created_at");
    return ok(data, error, "read the needs") ?? [];
  },
  async ownNeed(clientId, id) {
    const { data, error } = await getSupabase()
      .from("needs")
      .select("*, project:projects!inner(client_id)")
      .eq("id", id)
      .eq("project.client_id", clientId)
      .maybeSingle();
    if (error) throw new Error(`Could not read the need: ${error.message}`);
    if (!data) return null;
    const { project, ...need } = data as NeedRow & { project: unknown };
    void project;
    return need;
  },
  async markNeedSent(id) {
    const { data, error } = await getSupabase()
      .from("needs")
      .update({ status: "sent" })
      .eq("id", id)
      .eq("status", "open")
      .select("*")
      .maybeSingle();
    return ok(data, error, "update the need");
  },
  async approvals(projectId) {
    const { data, error } = await getSupabase()
      .from("approvals")
      .select(APPROVAL)
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });
    return ok(data, error, "read the approvals") ?? [];
  },
  async ownApproval(clientId, id) {
    const { data, error } = await getSupabase()
      .from("approvals")
      .select(`${APPROVAL}, project:projects!inner(client_id)`)
      .eq("id", id)
      .eq("project.client_id", clientId)
      .maybeSingle();
    if (error) throw new Error(`Could not read the approval: ${error.message}`);
    if (!data) return null;
    const { project, ...approval } = data as ApprovalRow & { project: unknown };
    void project;
    return approval;
  },
  async decide(id, status, note, userId) {
    const { data, error } = await getSupabase()
      .from("approvals")
      .update({ status, client_note: note, decided_at: new Date().toISOString(), decided_by: userId })
      .eq("id", id)
      .eq("status", "pending")
      .select(APPROVAL)
      .maybeSingle();
    return ok(data, error, "save the decision");
  },
  async readyFiles(projectId) {
    const { data, error } = await getSupabase()
      .from("files")
      .select("*")
      .eq("project_id", projectId)
      .eq("upload_status", "ready")
      .order("created_at", { ascending: false });
    return ok(data, error, "read the files") ?? [];
  },
  async ownFile(clientId, id) {
    const { data, error } = await getSupabase()
      .from("files")
      .select("*, project:projects!inner(client_id)")
      .eq("id", id)
      .eq("project.client_id", clientId)
      .maybeSingle();
    if (error) throw new Error(`Could not read the file: ${error.message}`);
    if (!data) return null;
    const { project, ...file } = data as FileRow & { project: unknown };
    void project;
    return file;
  },
  async needInProject(projectId, needId) {
    const { data, error } = await getSupabase().from("needs").select("id").eq("id", needId).eq("project_id", projectId).maybeSingle();
    return !!ok(data, error, "read the need");
  },
  async insertFile(file) {
    const { error } = await getSupabase().from("files").insert({ ...file, uploaded_by: "client" });
    ok(null, error, "save the file");
  },
  async deleteFile(id) {
    await getSupabase().from("files").delete().eq("id", id);
  },
  async signedUpload(path) {
    const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUploadUrl(path);
    return error || !data ? null : { url: data.signedUrl, token: data.token };
  },
  async objectExists(path) {
    const dir = path.slice(0, path.lastIndexOf("/"));
    const base = path.slice(path.lastIndexOf("/") + 1);
    const { data, error } = await getSupabase().storage.from(BUCKET).list(dir, { search: base, limit: 5 });
    return !error && !!data?.some((o) => o.name === base);
  },
  async markFileReady(id) {
    const { data, error } = await getSupabase().from("files").update({ upload_status: "ready" }).eq("id", id).select("*").maybeSingle();
    return ok(data, error, "update the file");
  },
  async signedDownload(path, name, seconds) {
    const { data, error } = await getSupabase().storage.from(BUCKET).createSignedUrl(path, seconds, { download: name });
    return error || !data ? null : data.signedUrl;
  },
};
