import Link from "next/link";
import { buttonClass, EmptyState } from "@/components/ui/form";
import { RANGES, StatsView } from "@/features/crm/components/stats-view";
import { getStats } from "@/features/crm/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "CRM: Overview" };

export default async function Page({ searchParams }: PageProps<"/crm">) {
  const raw = (await searchParams).range;
  const current = RANGES.find((r) => r.param === raw) ?? RANGES[0];
  const stats = await getStats(current.value);

  return (
    <>
      <nav aria-label="Period" className="mb-10 flex justify-end gap-5 text-sm sm:mb-14">
        {RANGES.map((r) => (
          <Link
            key={r.param}
            href={r.param === RANGES[0].param ? "/crm" : `/crm?range=${r.param}`}
            aria-current={r === current ? "true" : undefined}
            className={cn(
              "underline-offset-[6px] transition-colors",
              r === current ? "font-semibold text-foreground underline decoration-accent decoration-2" : "text-muted hover:text-foreground",
            )}
          >
            {r.label}
          </Link>
        ))}
      </nav>
      {stats.totalLeads === 0 ? (
        <>
          <h1 className="sr-only">Overview</h1>
          <EmptyState
            title="Nothing to measure yet"
            action={
              <Link href="/crm/capture" className={buttonClass("primary", "rounded-full px-5")}>
                Capture a lead
              </Link>
            }
          >
            Numbers appear here once you have leads and have logged messages and replies.
          </EmptyState>
        </>
      ) : (
        <StatsView stats={stats} />
      )}
    </>
  );
}
