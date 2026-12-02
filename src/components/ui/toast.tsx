"use client";

import { cn } from "@/lib/utils";

/** Toast pinned to the top of the screen. Stays until closed or an action is taken (errors shouldn't vanish). */
export function Toast({
  title,
  message,
  tone = "error",
  actions,
  onClose,
}: {
  title: string;
  message: string;
  tone?: "error" | "info";
  actions?: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "fixed top-4 left-1/2 z-50 w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-border",
        "animate-toast-in border-l-4 bg-surface p-4 shadow-2xl shadow-black/40",
        tone === "error" ? "border-l-danger" : "border-l-accent",
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-sm text-muted">{message}</p>
          {actions && <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 -mt-1 rounded px-1.5 text-lg leading-none text-muted hover:text-foreground"
        >
          ×
        </button>
      </div>
    </div>
  );
}
