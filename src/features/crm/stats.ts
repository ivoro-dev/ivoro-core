import type { ActivityType, CrmOption, DealStatus, LeadSource } from "./types";

/**
 * Overview numbers. Pure: give it rows, get numbers back (no database, no clock).
 *
 * How a lead is placed in the funnel: each lead gets the HIGHEST step its history proves,
 * and counts for every step before it. A call logged without a reply logged still counts
 * as replied, so the funnel never grows going down and a forgotten log doesn't hide a lead.
 * Steps come from activities and deals, never from stage labels.
 */

export const FUNNEL_STEPS = [
  { key: "captured", label: "Captured" },
  { key: "contacted", label: "Contacted" },
  { key: "replied", label: "Replied" },
  { key: "call", label: "Call" },
  { key: "proposal", label: "Proposal" },
  { key: "won", label: "Won" },
] as const;

export type StatsRange = 30 | 90 | null; // null = all time

export type StatsInput = {
  leads: { id: string; created_at: string; source: LeadSource; industry_id: string | null; stage_id: string }[];
  activities: { lead_id: string; type: ActivityType; occurred_at: string }[];
  deals: { lead_id: string; status: DealStatus; value: number | null; currency: string }[];
  stages: CrmOption[];
  industries: CrmOption[];
  /** YYYY-MM-DD in the business timezone. */
  today: string;
  /** ISO timestamp to YYYY-MM-DD in the business timezone. */
  toDay: (iso: string) => string;
  range: StatsRange;
};

export type Rate = { num: number; den: number; rate: number | null };

export type StatsResult = {
  range: StatsRange;
  leadsAdded: { count: number; previous: number | null };
  replyRate: Rate & { previous: number | null };
  callRate: Rate;
  pipeline: { currency: string; value: number; count: number }[];
  funnel: { key: string; label: string; count: number }[];
  stages: { id: string; label: string; count: number; share: number; kind: "open" | "quiet" | "closed" }[];
  bySource: (Rate & { key: string; leads: number })[];
  byIndustry: (Rate & { key: string; label: string; leads: number })[];
  activity: { day: string; sent: number; replies: number }[];
  /** Leads captured per day, last 30 days, oldest first. */
  leadsPerDay: { day: string; count: number }[];
  /** How many leads of each kind exist right now (all leads, not just the period). */
  segments: {
    source: { key: string; count: number }[];
    industry: { key: string; label: string; count: number }[];
  };
  totalLeads: number;
};

const OUTBOUND: ActivityType[] = ["message_sent", "follow_up"];

function rate(num: number, den: number): Rate {
  return { num, den, rate: den > 0 ? num / den : null };
}

export function addDaysTo(date: string, days: number): string {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** Funnel step index (0 to 5) each lead has reached. */
export function leadLevels(input: Pick<StatsInput, "leads" | "activities" | "deals">): Map<string, number> {
  const level = new Map<string, number>();
  for (const l of input.leads) level.set(l.id, 0);
  const raise = (id: string, to: number) => {
    const cur = level.get(id);
    if (cur !== undefined && to > cur) level.set(id, to);
  };
  for (const a of input.activities) {
    if (OUTBOUND.includes(a.type)) raise(a.lead_id, 1);
    else if (a.type === "reply_received") raise(a.lead_id, 2);
    else if (a.type === "call") raise(a.lead_id, 3);
    else if (a.type === "proposal_sent") raise(a.lead_id, 4);
  }
  for (const d of input.deals) raise(d.lead_id, d.status === "won" ? 5 : 4);
  return level;
}

export function computeStats(input: StatsInput): StatsResult {
  const { leads, today, toDay, range } = input;
  const level = leadLevels(input);

  const inWindow = (createdDay: string, from: number, to: number) => {
    // from/to are "days ago" bounds, 0 = today. Window is (today - to) .. (today - from).
    return createdDay >= addDaysTo(today, -to) && createdDay <= addDaysTo(today, -from);
  };

  const dayOf = new Map(leads.map((l) => [l.id, toDay(l.created_at)]));
  const current = range ? leads.filter((l) => inWindow(dayOf.get(l.id)!, 0, range - 1)) : leads;
  const previous = range ? leads.filter((l) => inWindow(dayOf.get(l.id)!, range, 2 * range - 1)) : null;

  const reply = (set: typeof leads) =>
    rate(set.filter((l) => level.get(l.id)! >= 2).length, set.filter((l) => level.get(l.id)! >= 1).length);

  const replyNow = reply(current);
  const replyPrev = previous ? reply(previous) : null;

  const funnel = FUNNEL_STEPS.map((s, i) => ({
    key: s.key,
    label: s.label,
    count: current.filter((l) => level.get(l.id)! >= i).length,
  }));

  // Pipeline value: open deals only, per currency, never mixed.
  const money = new Map<string, { value: number; count: number }>();
  for (const d of input.deals) {
    if (d.status !== "open") continue;
    const m = money.get(d.currency) ?? { value: 0, count: 0 };
    m.value += Number(d.value ?? 0);
    m.count += 1;
    money.set(d.currency, m);
  }
  const pipeline = [...money].map(([currency, m]) => ({ currency, ...m })).sort((a, b) => b.value - a.value);

  // Stage split is "right now" for every lead, not just the range.
  const stageCounts = new Map<string, number>();
  for (const l of leads) stageCounts.set(l.stage_id, (stageCounts.get(l.stage_id) ?? 0) + 1);
  const stages = input.stages
    .filter((s) => !s.archived || stageCounts.has(s.id))
    .map((s) => ({
      id: s.id,
      label: s.label,
      count: stageCounts.get(s.id) ?? 0,
      share: leads.length ? (stageCounts.get(s.id) ?? 0) / leads.length : 0,
      kind: (s.is_closed ? "closed" : s.needs_quiet_reason ? "quiet" : "open") as "open" | "quiet" | "closed",
    }));

  const group = <K extends string>(keyOf: (l: (typeof leads)[number]) => K | null) => {
    const keys = new Set<K>();
    for (const l of current) {
      const k = keyOf(l);
      if (k) keys.add(k);
    }
    return [...keys].map((key) => {
      const set = current.filter((l) => keyOf(l) === key);
      return { key, leads: set.length, ...reply(set) };
    });
  };
  const byRate = <T extends Rate & { leads: number }>(a: T, b: T) =>
    (b.rate ?? -1) - (a.rate ?? -1) || b.den - a.den || b.leads - a.leads;

  const bySource = group((l) => l.source).sort(byRate);
  const industryLabel = new Map(input.industries.map((i) => [i.id, i.label]));
  const byIndustry = group((l) => l.industry_id)
    .map((g) => ({ ...g, label: industryLabel.get(g.key) ?? "Unknown" }))
    .sort(byRate);

  const tally = (keyOf: (l: (typeof leads)[number]) => string) => {
    const m = new Map<string, number>();
    for (const l of leads) m.set(keyOf(l), (m.get(keyOf(l)) ?? 0) + 1);
    return [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  };
  const segments = {
    source: tally((l) => l.source),
    industry: tally((l) => l.industry_id ?? "none").map((x) => ({
      ...x,
      label: x.key === "none" ? "Not set" : (industryLabel.get(x.key) ?? "Unknown"),
    })),
  };

  // Events (not leads) per day for the last 14 days, oldest first.
  const days = Array.from({ length: 14 }, (_, i) => addDaysTo(today, i - 13));
  const perDay = new Map(days.map((d) => [d, { day: d, sent: 0, replies: 0 }]));
  for (const a of input.activities) {
    const bucket = perDay.get(toDay(a.occurred_at));
    if (!bucket) continue;
    if (OUTBOUND.includes(a.type)) bucket.sent += 1;
    else if (a.type === "reply_received") bucket.replies += 1;
  }

  const captured = new Map<string, number>();
  for (const l of leads) captured.set(dayOf.get(l.id)!, (captured.get(dayOf.get(l.id)!) ?? 0) + 1);
  const leadsPerDay = Array.from({ length: 30 }, (_, i) => {
    const day = addDaysTo(today, i - 29);
    return { day, count: captured.get(day) ?? 0 };
  });

  return {
    range,
    leadsAdded: { count: current.length, previous: previous ? previous.length : null },
    replyRate: { ...replyNow, previous: replyPrev?.rate ?? null },
    callRate: rate(
      current.filter((l) => level.get(l.id)! >= 3).length,
      current.filter((l) => level.get(l.id)! >= 2).length,
    ),
    pipeline,
    funnel,
    stages,
    bySource,
    byIndustry,
    activity: days.map((d) => perDay.get(d)!),
    leadsPerDay,
    segments,
    totalLeads: leads.length,
  };
}
