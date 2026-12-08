"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonClass } from "@/components/ui/form";
import { cn } from "@/lib/utils";

const tabs = [
  { label: "Overview", href: "/crm" },
  { label: "Today", href: "/crm/today" },
  { label: "Pipeline", href: "/crm/pipeline" },
  { label: "Gone quiet", href: "/crm/quiet" },
  { label: "All leads", href: "/crm/leads" },
  { label: "Apply update", href: "/crm/update" },
];

export function CrmNav() {
  const pathname = usePathname();
  const onCapture = pathname === "/crm/capture" || pathname === "/crm/leads/new";
  return (
    <div className="mb-8 flex items-center gap-3">
      <nav aria-label="CRM" className="fade-x -mx-1 min-w-0 flex-1 overflow-x-auto px-1 sm:mask-none">
        <ul className="inline-flex gap-1 rounded-full border border-border bg-surface p-1">
          {tabs.map((tab) => {
            const active = pathname === tab.href;
            return (
              <li key={tab.href} className="shrink-0">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors",
                    active ? "bg-raised font-semibold text-foreground" : "text-muted hover:text-foreground",
                  )}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* One way in: Capture (parse with AI), which links to the manual form. */}
      <Link
        href="/crm/capture"
        aria-current={onCapture ? "page" : undefined}
        className={buttonClass("solid", "shrink-0 rounded-full px-4")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="size-4">
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className="hidden sm:inline">New lead</span>
        <span className="sr-only sm:hidden">New lead</span>
      </Link>
    </div>
  );
}
