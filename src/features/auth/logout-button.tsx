import { logout } from "./actions";

function LogoutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" />
    </svg>
  );
}

export function LogoutButton({ compact = false }: { compact?: boolean }) {
  return (
    <form action={logout}>
      <button
        type="submit"
        aria-label={compact ? "Log out" : undefined}
        title={compact ? "Log out" : undefined}
        className={
          compact
            ? "inline-flex size-9 items-center justify-center rounded-[10px] text-muted hover:bg-raised hover:text-foreground"
            : "flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-sm text-muted hover:bg-raised hover:text-foreground"
        }
      >
        <LogoutIcon />
        {!compact && "Log out"}
      </button>
    </form>
  );
}
