"use client";

import { useState, useTransition } from "react";
import { Button, Card, Chip } from "@/components/ui/form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import { formatDateTime } from "@/lib/dates";
import { formatBytes } from "../files";
import type { ProjectFile } from "../queries";

function DownloadButton({ getUrl }: { getUrl: () => Promise<{ url?: string; error?: string }> }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        pending={pending}
        className="px-3 py-1 text-xs"
        onClick={() =>
          startTransition(async () => {
            const r = await getUrl();
            if (r.url) window.location.assign(r.url);
            else setError(r.error ?? "Could not download.");
          })
        }
      >
        Download
      </Button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </>
  );
}

/** Every file of the project, both ways. Ivoro can delete its own uploads; the client's files are read-only here. */
export function FileList({
  files,
  actions,
}: {
  files: ProjectFile[];
  actions: {
    getUrl: (fileId: string) => Promise<{ url?: string; error?: string }>;
    remove: (fileId: string) => Promise<void>;
  };
}) {
  return (
    <ul className="flex flex-col gap-3">
      {files.map((f) => {
        const parent = f.approval?.title ? `Approval: ${f.approval.title}` : f.need?.title ? `Request: ${f.need.title}` : null;
        return (
          <li key={f.id}>
            <Card className="p-4 sm:p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="min-w-0 flex-1 basis-48 break-words text-sm font-semibold">{f.name}</span>
                <Chip tone={f.uploaded_by === "ivoro" ? "neutral" : "accent"}>
                  {f.uploaded_by === "ivoro" ? "From Ivoro" : "From client"}
                </Chip>
                {f.upload_status === "pending" && <Chip tone="neutral">Upload unfinished</Chip>}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
                <span>{formatBytes(f.size_bytes)}</span>
                <span>{formatDateTime(f.created_at)}</span>
                {parent && <span className="min-w-0 truncate">{parent}</span>}
                <span className="ml-auto flex items-center gap-3">
                  {f.upload_status === "ready" && <DownloadButton getUrl={actions.getUrl.bind(null, f.id)} />}
                  {f.uploaded_by === "ivoro" && (
                    <ConfirmButton action={actions.remove.bind(null, f.id)} label="Delete" confirmLabel="Yes, delete" />
                  )}
                </span>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
