import { cn } from "@/lib/utils";

function initials(name: string) {
  const parts = name
    .replace(/[,.(].*$/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** Initials in a ring. `ring` marks someone who needs attention today (gold, the one important thing). */
export function Avatar({
  name,
  size = "md",
  ring = false,
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  ring?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border bg-raised font-semibold text-foreground",
        size === "sm" && "size-7 text-[11px]",
        size === "md" && "size-9 text-xs",
        size === "lg" && "size-14 text-base",
        ring ? "border-accent" : "border-border",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
