import Image from "next/image";
import Link from "next/link";
import { LogoutButton } from "@/features/auth/logout-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SidebarNav } from "./sidebar-nav";

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md" aria-label="Ivoro Core, overview">
      <Image src="/brand/ivoro-wordmark-gold.svg" alt="" width={78} height={16} className="light:hidden h-4 w-auto" priority />
      <Image src="/brand/ivoro-wordmark-deepgold.svg" alt="" width={78} height={16} className="dark:hidden h-4 w-auto" priority />
      <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-muted">Core</span>
    </Link>
  );
}

/** Sticky left rail on large screens; a sticky top bar with a sideways nav on small ones. */
export function Sidebar() {
  return (
    <aside
      className={
        "sticky top-0 z-30 flex flex-col border-border bg-surface/95 backdrop-blur " +
        "border-b lg:h-dvh lg:border-r lg:border-b-0 lg:px-4 lg:py-6"
      }
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-3 lg:mb-8 lg:px-2 lg:pt-0">
        <Wordmark />
        <div className="flex items-center gap-1 lg:hidden">
          <ThemeToggle compact />
          <LogoutButton compact />
        </div>
      </div>
      <SidebarNav />
      <div className="mt-auto hidden flex-col gap-0.5 border-t border-border pt-4 lg:flex">
        <ThemeToggle />
        <LogoutButton />
      </div>
    </aside>
  );
}
