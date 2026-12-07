// Pure helpers for shared project files (no database, no storage).

export const MAX_FILE_BYTES = 26_214_400; // 25 MB, same as the bucket and the files table
export const BUCKET = "portal-files";

/** A file name that is safe inside a storage path: ASCII letters, digits, dot, dash, underscore. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/-+\./g, ".")
    .replace(/^[-.]+|-+$/g, "");
  return (cleaned || "file").slice(-100);
}

/** `client/<clientId>/project/<projectId>/<fileId>-<safeName>` (see PORTAL-API / MILESTONES M3.1). */
export function storagePath(clientId: string, projectId: string, fileId: string, name: string): string {
  return `client/${clientId}/project/${projectId}/${fileId}-${safeName(name)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
