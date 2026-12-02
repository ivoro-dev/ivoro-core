// The prospect card: plain text copied from a lead and pasted into the outreach chat
// (a Claude Project). The `lead:` line is what the chat's CORE-UPDATE block must echo
// back, so updates always land on the right lead. Format spec: docs/OUTREACH-PIPELINE.md.

import { formatDateTime, isoToDate, today } from "@/lib/dates";
import { ACTIVITY_TYPES, AUDIT_STATUSES, LEAD_SOURCES, countryName } from "./constants";
import type { Activity, CrmOption, LeadOverview, OptionsByList } from "./types";

const active = (options: CrmOption[]) =>
  options
    .filter((o) => !o.archived)
    .map((o) => o.label)
    .join(", ");

const label = (options: CrmOption[], id: string | null) => (id ? options.find((o) => o.id === id)?.label : null);

export function buildProspectCard(lead: LeadOverview, options: OptionsByList, activities: Activity[]): string {
  const line = (key: string, value: string | null | undefined) => (value ? `${key}: ${value}` : null);
  const stage = label(options.stage, lead.stage_id);
  const quiet = label(options.quiet_reason, lead.quiet_reason_id);

  const recent = activities.slice(0, 8).map((a) => {
    const note = a.note ? ` | ${a.note.replace(/\s+/g, " ")}` : "";
    return `- ${isoToDate(a.occurred_at)} ${a.type}${note}`;
  });

  return [
    "=== IVORO PROSPECT CARD ===",
    `lead: ${lead.id}`,
    line("Name", lead.name),
    line("Business", lead.business_name),
    line("Industry", label(options.industry, lead.industry_id)),
    line("Country", countryName(lead.country)),
    line("LinkedIn", lead.linkedin),
    line("Website", lead.website),
    line("Instagram", lead.instagram),
    line("Email", lead.email),
    line("Source", LEAD_SOURCES[lead.source]),
    "",
    `Stage: ${stage ?? "unknown"}${quiet ? ` (${quiet})` : ""}`,
    `Next follow-up: ${lead.is_closed ? "none (closed)" : lead.next_follow_up ?? "not set"}`,
    `Follow-ups done: ${lead.follow_ups_done}`,
    line("First touch", lead.first_touch ? formatDateTime(lead.first_touch) : null),
    line("Last touch", lead.last_touch ? formatDateTime(lead.last_touch) : null),
    line("Audit", lead.audit_status ? `${AUDIT_STATUSES[lead.audit_status]}${lead.audit_link ? `, ${lead.audit_link}` : ""}` : null),
    "",
    "Profile summary:",
    lead.profile_summary?.trim() || "(none yet)",
    "",
    "Conversation summary:",
    lead.conversation_summary?.trim() || "(no conversation yet)",
    "",
    "Recent activity (newest first):",
    ...(recent.length ? recent : ["(none)"]),
    "",
    `Card made: ${today()}`,
    `Stages: ${active(options.stage)}`,
    `Quiet reasons: ${active(options.quiet_reason)}`,
    `Activity types: ${Object.keys(ACTIVITY_TYPES).join(", ")}`,
    "=== END CARD ===",
  ]
    .filter((l) => l !== null)
    .join("\n");
}
