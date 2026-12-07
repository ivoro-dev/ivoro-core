"use client";

import { useRef, useState, useTransition } from "react";
import { Button, Field, inputClass } from "@/components/ui/form";
import type { StartUploadInput, StartUploadResult } from "../file-actions";
import { MAX_FILE_BYTES } from "../files";

type Choice = { id: string; title: string };

/** Upload a deliverable. The browser sends the bytes straight to storage, then Core confirms them. */
export function FileUpload({
  start,
  complete,
  needs,
  approvals,
}: {
  start: (input: StartUploadInput) => Promise<StartUploadResult>;
  complete: (fileId: string) => Promise<{ ok: boolean; error?: string }>;
  needs: Choice[];
  approvals: Choice[];
}) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(fd: FormData) {
    setError(null);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return setError("Choose a file first.");
    if (file.size > MAX_FILE_BYTES) return setError("That file is over 25 MB.");
    const attach = String(fd.get("attach") ?? "");
    const [kind, id] = attach.split(":");

    startTransition(async () => {
      try {
        const begun = await start({
          name: file.name,
          sizeBytes: file.size,
          mime: file.type || "application/octet-stream",
          needId: kind === "need" ? id : null,
          approvalId: kind === "approval" ? id : null,
        });
        if (!begun.ok) return setError(begun.error);

        const body = new FormData();
        body.append("cacheControl", "3600");
        body.append("", file);
        const res = await fetch(begun.uploadUrl, { method: "PUT", body });
        if (!res.ok) return setError("The upload failed. Try again (an unfinished file shows in the list and can be deleted).");

        const done = await complete(begun.fileId);
        if (!done.ok) return setError(done.error ?? "Could not confirm the upload.");
        form.current?.reset();
      } catch {
        setError("The upload failed. Check your connection and try again.");
      }
    });
  }

  return (
    <form ref={form} action={submit} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="File" hint="Up to 25 MB.">
          <input name="file" type="file" required className={inputClass} />
        </Field>
        <Field label="Attach to" hint="Optional. Shows the file next to a request or approval.">
          <select name="attach" defaultValue="" className={inputClass}>
            <option value="">Just the project</option>
            {approvals.length > 0 && (
              <optgroup label="Approvals">
                {approvals.map((a) => (
                  <option key={a.id} value={`approval:${a.id}`}>
                    {a.title}
                  </option>
                ))}
              </optgroup>
            )}
            {needs.length > 0 && (
              <optgroup label="Requests">
                {needs.map((n) => (
                  <option key={n.id} value={`need:${n.id}`}>
                    {n.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </Field>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          Upload
        </Button>
      </div>
    </form>
  );
}
