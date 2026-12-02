import { notFound } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { Card, Chip } from "@/components/ui/form";
import {
  addActivity,
  deleteActivity,
  deleteDeal,
  deleteLead,
  saveDeal,
  updateLead,
} from "@/features/crm/actions";
import { buildProspectCard } from "@/features/crm/card";
import { ActivityForm } from "@/features/crm/components/activity-form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import { CopyButton } from "@/features/crm/components/copy-button";
import { DealForm } from "@/features/crm/components/deal-form";
import { LeadForm } from "@/features/crm/components/lead-form";
import { FollowUpDate } from "@/features/crm/components/lead-table";
import { UpdateForm } from "@/features/crm/components/update-form";
import { ACTIVITY_TYPES, DEAL_STATUSES, LEAD_SOURCES, countryName } from "@/features/crm/constants";
import { getLead, getOptions, optionLabel } from "@/features/crm/queries";
import { applyCoreUpdate } from "@/features/crm/update-actions";
import { addDays, formatDate, formatDateTime, today } from "@/lib/dates";

export async function generateMetadata({ params }: PageProps<"/crm/leads/[id]">) {
  const data = await getLead((await params).id);
  return { title: data ? `CRM: ${data.lead.name}` : "CRM: Lead" };
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 truncate text-sm font-semibold text-foreground">{children}</dd>
    </div>
  );
}

function money(value: number | null, currency: string) {
  if (value === null) return "No value";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

const linkPill =
  "inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-body transition-colors hover:border-muted/50 hover:text-foreground";

export default async function Page({ params }: PageProps<"/crm/leads/[id]">) {
  const { id } = await params;
  const [data, options] = await Promise.all([getLead(id), getOptions()]);
  if (!data) notFound();
  const { lead, activities, deals } = data;
  const hasCall = activities.some((a) => a.type === "call");
  const card = buildProspectCard(lead, options, activities);
  const industry = optionLabel(options.industry, lead.industry_id);
  const country = countryName(lead.country);
  const instagram = lead.instagram
    ? /^https?:/.test(lead.instagram)
      ? lead.instagram
      : `https://instagram.com/${lead.instagram.replace(/^@/, "")}`
    : null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-5">
        <div className="flex min-w-0 items-start gap-4">
          <Avatar name={lead.name} size="lg" />
          <div className="min-w-0">
            <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] break-words">{lead.name}</h1>
            <p className="mt-1 text-sm text-muted">{lead.business_name || "No business details yet"}</p>
            {(industry || country) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {industry && <Chip>{industry}</Chip>}
                {country && <Chip>{country}</Chip>}
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {lead.email && (
                <a href={`mailto:${lead.email}`} className={linkPill}>
                  {lead.email}
                </a>
              )}
              {lead.website && (
                <a href={lead.website} target="_blank" rel="noreferrer" className={linkPill}>
                  Website
                </a>
              )}
              {lead.linkedin && (
                <a href={lead.linkedin} target="_blank" rel="noreferrer" className={linkPill}>
                  LinkedIn
                </a>
              )}
              {instagram && (
                <a href={instagram} target="_blank" rel="noreferrer" className={linkPill}>
                  Instagram
                </a>
              )}
              {lead.audit_link && (
                <a href={lead.audit_link} target="_blank" rel="noreferrer" className={linkPill}>
                  Audit
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <CopyButton text={card} label="Copy card for chat" variant="primary" />
          <ConfirmButton
            action={deleteLead.bind(null, lead.id)}
            label="Delete lead"
            confirmLabel="Yes, delete"
            message="Also deletes its activity and deals."
          />
        </div>
      </header>

      <dl className="grid grid-cols-2 divide-border overflow-hidden rounded-2xl border border-border bg-surface sm:grid-cols-3 lg:grid-cols-6 [&>div]:border-border [&>div]:border-b lg:[&>div]:border-b-0 lg:[&>div:not(:last-child)]:border-r">
        <Stat label="Stage">
          {optionLabel(options.stage, lead.stage_id)}
          {lead.quiet_reason_id && (
            <span className="block truncate text-xs font-normal text-muted">
              {optionLabel(options.quiet_reason, lead.quiet_reason_id)}
            </span>
          )}
        </Stat>
        <Stat label="Next follow-up">
          {lead.is_closed ? <span className="font-normal text-muted">Closed</span> : <FollowUpDate date={lead.next_follow_up} />}
        </Stat>
        <Stat label="Follow-ups sent">{lead.follow_ups_done}</Stat>
        <Stat label="First touch">{formatDateTime(lead.first_touch)}</Stat>
        <Stat label="Last touch">{formatDateTime(lead.last_touch)}</Stat>
        <Stat label="Source">{LEAD_SOURCES[lead.source]}</Stat>
      </dl>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Apply update from chat" description="Paste the CORE-UPDATE block the outreach chat gave you.">
            <UpdateForm action={applyCoreUpdate.bind(null, lead.id)} />
          </Card>

          <Card title="Log activity">
            <ActivityForm
              action={addActivity.bind(null, lead.id)}
              stages={options.stage}
              currentStageId={lead.stage_id}
              suggestedFollowUp={formatDate(addDays(today(), 3))}
            />
          </Card>

          <Card title="Timeline" description={activities.length ? undefined : "Nothing logged yet. Every message and reply lands here."}>
            {activities.length > 0 && (
              <ol className="relative ml-1.5 border-l border-border">
                {activities.map((a, i) => (
                  <li key={a.id} className="relative pb-5 pl-6 last:pb-0">
                    <span
                      aria-hidden="true"
                      className={`absolute top-1.5 -left-[5px] size-2.5 rounded-full border-2 border-surface ${i === 0 ? "bg-accent" : "bg-muted/60"}`}
                    />
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm">
                          <span className="font-semibold text-foreground">{ACTIVITY_TYPES[a.type]}</span>
                          <span className="ml-2 text-xs text-muted tabular-nums">{formatDateTime(a.occurred_at)}</span>
                        </p>
                        {a.note && <p className="mt-1 text-sm leading-relaxed break-words text-body">{a.note}</p>}
                      </div>
                      <ConfirmButton action={deleteActivity.bind(null, a.id)} label="Delete" confirmLabel="Delete" compact />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card title="Deals">
            <div className="flex flex-col gap-3">
              {deals.map((deal) => (
                <details key={deal.id} className="group rounded-xl border border-border bg-raised/50 open:bg-transparent">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                    <span className="font-semibold text-foreground">
                      {optionLabel(options.offer, deal.offer_id) ?? "Deal"}, {money(deal.value, deal.currency)}
                      {deal.care_retainer && deal.care_retainer_monthly !== null && (
                        <span className="font-normal text-muted"> + {money(deal.care_retainer_monthly, deal.currency)}/mo care</span>
                      )}
                    </span>
                    <Chip tone={deal.status === "won" ? "success" : deal.status === "lost" ? "danger" : "neutral"}>
                      {DEAL_STATUSES[deal.status]}
                      {deal.status === "lost" && deal.lost_reason_id && `: ${optionLabel(options.lost_reason, deal.lost_reason_id)}`}
                      {deal.close_date && `, ${formatDate(deal.close_date)}`}
                    </Chip>
                  </summary>
                  <div className="flex flex-col gap-4 border-t border-border px-4 py-4">
                    <DealForm
                      action={saveDeal.bind(null, lead.id, deal.id)}
                      offers={options.offer}
                      lostReasons={options.lost_reason}
                      deal={deal}
                    />
                    <ConfirmButton action={deleteDeal.bind(null, deal.id)} label="Delete deal" confirmLabel="Yes, delete" />
                  </div>
                </details>
              ))}
              {hasCall ? (
                <details open={!deals.length} className="rounded-xl border border-dashed border-border">
                  <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-foreground">Add a deal</summary>
                  <div className="border-t border-border px-4 py-4">
                    <DealForm action={saveDeal.bind(null, lead.id, null)} offers={options.offer} lostReasons={options.lost_reason} />
                  </div>
                </details>
              ) : (
                <p className="text-sm leading-relaxed text-muted">
                  Deals come after a call. Log a Call activity and you can add one here.
                </p>
              )}
            </div>
          </Card>
        </div>

        <Card title="Details" className="self-start">
          <LeadForm action={updateLead.bind(null, lead.id)} options={options} lead={lead} submitLabel="Save changes" />
        </Card>
      </div>
    </div>
  );
}
