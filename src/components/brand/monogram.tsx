import { cn } from "@/lib/utils";

/** The Ivoro split ring. Inherits colour from `currentColor`. */
export function Monogram({ className, half }: { className?: string; half?: "top" | "bottom" }) {
  return (
    <svg viewBox="0 0 265 257" aria-hidden="true" className={cn("shrink-0", className)}>
      {half !== "bottom" && (
        <path fill="currentColor" d="M0,121.25 A132.5,128.25 0 0 1 265,121.25 L233.04,121.25 A101,96.75 0 0 0 31.96,121.25 Z" />
      )}
      {half !== "top" && (
        <path fill="currentColor" d="M0,135.25 A132.5,128.25 0 0 0 265,135.25 L233.04,135.25 A101,96.75 0 0 1 31.96,135.25 Z" />
      )}
    </svg>
  );
}
