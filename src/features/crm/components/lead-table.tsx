import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Chip, EmptyState } from "@/components/ui/form";
import { daysFromToday, formatDate, formatDateTime, relativeDay } from "@/lib/dates";
import { LEAD_SOURCES } from "../constants";
import { optionLabel } from "../queries";
import type { LeadOverview, OptionsByList } from "../types";

/** Follow-up as a friendly chip: gold for today, warm red when late, plain otherwise. */
export function FollowUpDate({ date }: { date: string | null }) {
  if (!date) return <span className="text-sm text-muted">No date</span>;
  const n = daysFromToday(date);
  return (
    <Chip tone={n < 0 ? "danger" : n === 0 ? "accent" : "neutral"} className="tabular-nums">
      <span title={formatDate(date)}>{relativeDay(date)}</span>
    </Chip>
  );
}

const grid = "md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1.1fr)_4.5rem] md:items-center md:gap-4";

export function LeadTable({
  leads,
  options,
  empty,
  emptyTitle = "Nothing here yet",
  emptyAction,
}: {
  leads: LeadOverview[];
  options: OptionsByList;
  empty: string;
  emptyTitle?: string;
  emptyAction?: React.ReactNode;
}) {
  if (!leads.length) {
    return (
      <EmptyState title={emptyTitle} action={emptyAction}>
        {empty}
      </EmptyState>
    );
  }
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className={`hidden border-b border-border px-5 py-3 text-xs font-medium text-muted ${grid}`} aria-hidden="true">
        <span>Lead</span>
        <span>Stage</span>
        <span>Source</span>
        <span>Follow-up</span>
        <span>Last touch</span>
        <span className="text-right">Follow-ups</span>
      </div>
      <ul className="divide-y divide-border">
        {leads.map((lead) => {
          const dueNow = !lead.is_closed && !!lead.next_follow_up && daysFromToday(lead.next_follow_up) <= 0;
          return (
            <li key={lead.id}>
              <Link
                href={`/crm/leads/${lead.id}`}
                className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors hover:bg-raised/60 ${grid}`}
              >
                <span className="flex min-w-0 flex-1 basis-full items-center gap-3 md:basis-auto">
                  <Avatar name={lead.name} ring={dueNow} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-foreground">{lead.name}</span>
                    <span className="block truncate text-xs text-muted">{lead.business_name || "No business yet"}</span>
                  </span>
                </span>
                <span className="min-w-0 text-sm text-body">
                  <span className="block truncate">{optionLabel(options.stage, lead.stage_id)}</span>
                  {lead.quiet_reason_id && (
                    <span className="block truncate text-xs text-muted">
                      {optionLabel(options.quiet_reason, lead.quiet_reason_id)}
                    </span>
                  )}
                </span>
                <span className="hidden truncate text-sm text-muted md:block">{LEAD_SOURCES[lead.source]}</span>
                <span>{lead.is_closed ? <span className="text-sm text-muted">Closed</span> : <FollowUpDate date={lead.next_follow_up} />}</span>
                <span className="hidden truncate text-sm text-muted tabular-nums md:block">{formatDateTime(lead.last_touch)}</span>
                <span className="hidden text-right text-sm text-body tabular-nums md:block" title="Follow-ups sent">
                  {lead.follow_ups_done}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
