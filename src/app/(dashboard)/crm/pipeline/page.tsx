import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { FollowUpDate } from "@/features/crm/components/lead-table";
import { getLeads, getOptions, optionLabel } from "@/features/crm/queries";
import { daysFromToday } from "@/lib/dates";

export const metadata = { title: "CRM: Pipeline" };

export default async function Page({ searchParams }: PageProps<"/crm/pipeline">) {
  const showClosed = (await searchParams).closed === "1";
  const [leads, options] = await Promise.all([getLeads({ includeClosed: showClosed }), getOptions()]);

  const columns = options.stage
    .filter((s) => showClosed || !s.is_closed)
    .map((stage) => ({ stage, leads: leads.filter((l) => l.stage_id === stage.id) }))
    .filter((c) => !c.stage.archived || c.leads.length > 0);

  const count = `${leads.length} ${showClosed ? "" : "open "}${leads.length === 1 ? "lead" : "leads"}`;

  return (
    <>
      <PageHeader
        title="Pipeline"
        description={`${count}, by stage. Scroll sideways for later stages.`}
        actions={
          <Link href={showClosed ? "/crm/pipeline" : "/crm/pipeline?closed=1"} className={buttonClass("ghost", "rounded-full")}>
            {showClosed ? "Hide closed stages" : "Show closed stages"}
          </Link>
        }
      />
      {/* Scrolls inside itself; the page never gets wider than the screen. */}
      <div className="fade-x -mx-4 overflow-x-auto px-4 pb-2 sm:-mx-8 sm:px-8">
        <div className="flex snap-x items-start gap-3">
          {columns.map(({ stage, leads }) => (
            <section
              key={stage.id}
              aria-label={stage.label}
              className="flex w-[17rem] shrink-0 snap-start flex-col rounded-2xl border border-border bg-surface"
            >
              <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
                <h2 className="truncate text-sm font-semibold">{stage.label}</h2>
                <span className="rounded-full bg-raised px-2 py-0.5 text-xs font-medium text-muted tabular-nums">
                  {leads.length}
                </span>
              </header>
              <ul className="flex flex-col gap-2 px-2 pb-2">
                {leads.map((lead) => (
                  <li key={lead.id}>
                    <Link
                      href={`/crm/leads/${lead.id}`}
                      className="flex gap-3 rounded-xl border border-transparent bg-raised p-3 transition-colors hover:border-border"
                    >
                      <Avatar
                        name={lead.name}
                        size="sm"
                        ring={!lead.is_closed && !!lead.next_follow_up && daysFromToday(lead.next_follow_up) <= 0}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground">{lead.name}</span>
                        {lead.business_name && <span className="block truncate text-xs text-muted">{lead.business_name}</span>}
                        {lead.quiet_reason_id && (
                          <span className="block truncate text-xs text-muted">
                            {optionLabel(options.quiet_reason, lead.quiet_reason_id)}
                          </span>
                        )}
                        {!lead.is_closed && (
                          <span className="mt-2 block">
                            <FollowUpDate date={lead.next_follow_up} />
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
                {!leads.length && (
                  <li className="rounded-xl border border-dashed border-border px-3 py-5 text-center text-xs text-muted">
                    No one here
                  </li>
                )}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
