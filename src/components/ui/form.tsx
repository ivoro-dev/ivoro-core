import { Monogram } from "@/components/brand/monogram";
import { cn } from "@/lib/utils";

export const inputClass =
  "w-full min-w-0 rounded-[10px] border border-border bg-raised px-3 py-2 text-sm text-foreground placeholder:text-muted/70 " +
  "outline-none transition-colors hover:border-muted/40 focus:border-accent focus-visible:outline-none disabled:opacity-60";

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-sm", className)}>
      <span className="font-medium text-body">{label}</span>
      {children}
      {hint && <span className="text-xs leading-relaxed text-muted">{hint}</span>}
    </label>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn("size-4 animate-spin", className)}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** primary = gold, for the one most important action on a screen. solid = ivory ink, for everyday saves. */
type Variant = "primary" | "solid" | "secondary" | "ghost" | "danger";

export const buttonClass = (variant: Variant = "secondary", className?: string) =>
  cn(
    "relative inline-flex items-center justify-center gap-2 rounded-[10px] px-3.5 py-2 text-sm font-medium whitespace-nowrap",
    "transition-colors disabled:cursor-not-allowed disabled:opacity-60",
    variant === "primary" && "bg-accent font-semibold text-accent-foreground hover:brightness-105",
    variant === "solid" && "bg-foreground font-semibold text-background hover:opacity-90",
    variant === "secondary" && "border border-border bg-surface text-foreground hover:bg-raised",
    variant === "ghost" && "text-muted hover:bg-raised hover:text-foreground",
    variant === "danger" && "border border-danger/40 text-danger hover:bg-danger/10",
    className,
  );

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; pending?: boolean };

/** `pending` shows a spinner over the label but keeps the label's width, so nothing around it moves. */
export function Button({ variant = "secondary", pending = false, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button {...props} disabled={disabled || pending} aria-busy={pending || undefined} className={buttonClass(variant, className)}>
      <span className={cn("inline-flex items-center gap-2", pending && "invisible")}>{children}</span>
      {pending && (
        <span className="absolute inset-0 flex items-center justify-center">
          <Spinner />
        </span>
      )}
    </button>
  );
}

export function FormMessage({ state }: { state: { error?: string; ok?: boolean } }) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="rounded-[10px] border border-danger/35 bg-danger/8 px-3 py-2.5 text-sm leading-relaxed text-foreground"
      >
        {state.error}
      </p>
    );
  }
  return null;
}

export function Card({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-6", className)}>
      {(title || actions) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>}
            {description && <p className="mt-1 text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

/** Small rounded tag for a stage, source or status. */
export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "accent" | "danger" | "success";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2.5 py-0.5 text-xs font-medium",
        tone === "neutral" && "border-border bg-raised text-body",
        tone === "accent" && "border-accent/50 text-accent",
        tone === "danger" && "border-danger/40 bg-danger/8 text-danger",
        tone === "success" && "border-success/40 text-success",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Grey placeholder block for skeletons. */
export function Bone({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-shimmer rounded-[10px] bg-raised", className)} />;
}

/** Friendly empty state: what's missing and what to do next. */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
      <Monogram className="h-8 w-8 text-muted/40" />
      <p className="text-[15px] font-semibold text-foreground">{title}</p>
      {children && <p className="max-w-sm text-sm leading-relaxed text-muted">{children}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
