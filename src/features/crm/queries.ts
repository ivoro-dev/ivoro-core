import "server-only";
import { today } from "@/lib/dates";
import { crmDb } from "./db";
import type { Activity, CrmOption, Deal, LeadOverview, OptionsByList } from "./types";

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data as T;
}

/** All options for every list, in display order. Includes archived ones, because old records still need their labels. */
export async function getOptions(): Promise<OptionsByList> {
  const db = await crmDb();
  const rows = unwrap(await db.from("crm_options").select("*").order("position").order("label"));
  const lists: OptionsByList = { industry: [], stage: [], quiet_reason: [], offer: [], lost_reason: [] };
  for (const row of rows) lists[row.list].push(row);
  return lists;
}

export function optionLabel(options: CrmOption[], id: string | null | undefined) {
  if (!id) return null;
  return options.find((o) => o.id === id)?.label ?? null;
}

/** Today view: open leads whose next follow-up is today or earlier. */
export async function getTodayLeads(): Promise<LeadOverview[]> {
  const db = await crmDb();
  return unwrap(
    await db
      .from("lead_overview")
      .select("*")
      .eq("is_closed", false)
      .lte("next_follow_up", today())
      .order("next_follow_up")
      .order("last_touch", { ascending: true, nullsFirst: true }),
  );
}

export async function getLeads(opts: { q?: string; includeClosed?: boolean } = {}): Promise<LeadOverview[]> {
  const db = await crmDb();
  let query = db.from("lead_overview").select("*");
  if (!opts.includeClosed) query = query.eq("is_closed", false);
  // Strip characters that have meaning in PostgREST filter syntax.
  const q = opts.q?.trim().replace(/[%,()*:."\\]/g, " ").trim();
  if (q) {
    const like = `"*${q}*"`;
    query = query.or(`name.ilike.${like},business_name.ilike.${like},email.ilike.${like}`);
  }
  return unwrap(await query.order("updated_at", { ascending: false }).limit(500));
}

/** Gone quiet view: leads in a stage that needs a quiet reason. */
export async function getQuietLeads(): Promise<LeadOverview[]> {
  const db = await crmDb();
  return unwrap(
    await db.from("lead_overview").select("*").eq("needs_quiet_reason", true).order("next_follow_up"),
  );
}

export async function getLead(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await crmDb();
  const [lead, activities, deals] = await Promise.all([
    db.from("lead_overview").select("*").eq("id", id).maybeSingle(),
    db.from("activities").select("*").eq("lead_id", id).order("occurred_at", { ascending: false }),
    db.from("deals").select("*").eq("lead_id", id).order("created_at", { ascending: false }),
  ]);
  const row = unwrap(lead);
  if (!row) return null;
  return { lead: row, activities: unwrap(activities) as Activity[], deals: unwrap(deals) as Deal[] };
}

/** How many leads use each stage, industry and quiet reason, and how many deals use each offer and lost reason. */
export async function getOptionUsage(): Promise<Map<string, number>> {
  const db = await crmDb();
  const [leads, deals] = await Promise.all([
    db.from("leads").select("stage_id, industry_id, quiet_reason_id"),
    db.from("deals").select("offer_id, lost_reason_id"),
  ]);
  const counts = new Map<string, number>();
  const bump = (id: string | null) => id && counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const l of unwrap(leads)) [l.stage_id, l.industry_id, l.quiet_reason_id].forEach(bump);
  for (const d of unwrap(deals)) [d.offer_id, d.lost_reason_id].forEach(bump);
  return counts;
}
