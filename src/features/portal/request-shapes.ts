import type { Database } from "@/lib/supabase/database.types";

// Rows to the JSON of PORTAL-API.md for needs, approvals and files. Pure, so it is tested without a database.

type Tables = Database["public"]["Tables"];
export type NeedRow = Tables["needs"]["Row"];
export type ApprovalRow = Tables["approvals"]["Row"] & { decider: { display_name: string } | null };
export type FileRow = Tables["files"]["Row"];

export const toFile = (f: FileRow) => ({
  id: f.id,
  name: f.name,
  sizeBytes: f.size_bytes,
  mime: f.mime,
  uploadedBy: f.uploaded_by,
  createdAt: f.created_at,
  needId: f.need_id,
});

export const toNeed = (n: NeedRow, files: FileRow[]) => ({
  id: n.id,
  title: n.title,
  details: n.details,
  status: n.status,
  dueOn: n.due_on,
  files: files.filter((f) => f.need_id === n.id).map(toFile),
});

/** `file` is the first ready file attached to the approval, or null. */
export const toApproval = (a: ApprovalRow, files: FileRow[]) => {
  const file = files.find((f) => f.approval_id === a.id);
  return {
    id: a.id,
    title: a.title,
    details: a.details,
    linkUrl: a.link_url,
    file: file ? toFile(file) : null,
    milestoneId: a.milestone_id,
    status: a.status,
    clientNote: a.client_note,
    decidedAt: a.decided_at,
    decidedBy: a.decider?.display_name ?? null,
  };
};
