"use client";

import { useState } from "react";
import { Button } from "@/components/ui/form";

/** Copies text to the clipboard. Falls back to a selectable box if the browser blocks it. */
export function CopyButton({
  text,
  label = "Copy",
  variant = "secondary",
}: {
  text: string;
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
      setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button type="button" variant={variant} onClick={copy} className="rounded-full px-4">
        {/* Both labels share one grid cell so the button keeps its width when the text changes. */}
        <span className="grid">
          <span className={`col-start-1 row-start-1 ${status === "copied" ? "invisible" : ""}`}>{label}</span>
          <span aria-live="polite" className={`col-start-1 row-start-1 text-center ${status === "copied" ? "" : "invisible"}`}>
            Copied
          </span>
        </span>
      </Button>
      {status === "failed" && (
        <textarea
          readOnly
          rows={8}
          value={text}
          aria-label="Text to copy, select and copy it"
          onFocus={(e) => e.currentTarget.select()}
          className="w-full max-w-80 rounded-[10px] border border-border bg-raised p-2 font-mono text-xs"
        />
      )}
    </div>
  );
}
