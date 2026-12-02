import { Button } from "@/components/ui/form";
import { cn } from "@/lib/utils";

/** A destructive action behind a two-step reveal, so it needs no browser dialog. */
export function ConfirmButton({
  action,
  label,
  confirmLabel,
  message,
  compact = false,
}: {
  action: () => Promise<void>;
  label: string;
  confirmLabel: string;
  message?: string;
  /** Icon-sized trigger for rows (timeline). */
  compact?: boolean;
}) {
  return (
    <details className="group shrink-0 text-sm">
      <summary
        aria-label={compact ? label : undefined}
        className={cn(
          "cursor-pointer list-none rounded-lg text-muted transition-colors hover:text-danger",
          compact ? "flex size-7 items-center justify-center hover:bg-raised" : "px-1 py-0.5",
        )}
      >
        {compact ? (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className="size-4">
            <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" />
          </svg>
        ) : (
          <>
            <span className="group-open:hidden">{label}</span>
            <span className="hidden group-open:inline">Cancel</span>
          </>
        )}
      </summary>
      <form action={action} className="mt-2 flex flex-wrap items-center justify-end gap-2">
        {message && <span className="text-xs text-muted">{message}</span>}
        <Button type="submit" variant="danger" className="px-2.5 py-1 text-xs">
          {confirmLabel}
        </Button>
      </form>
    </details>
  );
}
