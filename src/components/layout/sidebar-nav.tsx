"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { dashboardNav } from "@/config/site";
import { cn } from "@/lib/utils";

const icons: Record<string, React.ReactNode> = {
  "/": <path d="M4 13h6V4H4zM14 20h6v-9h-6zM14 4v3h6V4zM4 20h6v-3H4z" />,
  "/crm": (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.4 3.3-5.5 6.5-5.5s5.7 2.1 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.8 2.6 2.6 3 5.2" />
    </>
  ),
  "/clients": <path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16" />,
  "/content/blog": <path d="M5 4h10l4 4v12H5zM14 4v5h5M8.5 13h7M8.5 16.5h5" />,
  "/content/reels": (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="3" />
      <path d="m10.5 9.5 4 2.5-4 2.5z" />
    </>
  ),
  "/settings": (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
};

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="fade-x overflow-x-auto px-2 lg:mask-none lg:overflow-visible lg:px-0">
      <ul className="flex gap-1 px-2 py-2 lg:flex-col lg:px-0 lg:py-0">
        {dashboardNav.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-sm transition-colors",
                  active ? "bg-raised font-semibold text-foreground" : "text-muted hover:bg-raised/60 hover:text-foreground",
                )}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className={cn("size-[18px] shrink-0", active && "text-accent")}
                >
                  {icons[item.href]}
                </svg>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
