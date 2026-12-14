"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { localInputToIso, today } from "@/lib/dates";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { ADDED_BY } from "./added-by";
import { ACTIVITY_TYPES, AUDIT_STATUSES, COUNTRIES, CURRENCIES, DEAL_STATUSES, LEAD_SOURCES } from "./constants";
import { crmDb, dbErrorMessage } from "./db";
import * as p from "./parse";
import type { ActivityType, AuditStatus, DealStatus, FormState, LeadSource, OptionList } from "./types";

type Db = Awaited<ReturnType<typeof crmDb>>;

const keys = <T extends string>(o: Record<T, string>) => Object.keys(o) as T[];

async function fail(fd: FormData, e: unknown): Promise<FormState> {
  if (e instanceof p.InputError) return { error: e.message, values: p.formValues(fd) };
  throw e;
}

async function getStage(db: Db, id: string | null) {
  if (!id) throw new p.InputError("Stage is required.");
  const { data } = await db.from("crm_options").select("*").eq("id", id).eq("list", "stage").maybeSingle();
  if (!data) throw new p.InputError("Pick a valid stage.");
  return data;
}

/** The stage every new lead starts at (New). Stages are fixed; exactly one has is_start. */
async function getStartStage(db: Db) {
  const { data } = await db.from("crm_options").select("*").eq("list", "stage").eq("is_start", true).maybeSingle();
  if (!data) throw new p.InputError("The CRM has no start stage. Check the stages in the database.");
  return data;
}

// Leads ------------------------------------------------------------------------

/** New leads always start at the start stage with a follow-up of today; the form's stage and date are ignored. */
async function parseLead(db: Db, fd: FormData, isNew: boolean) {
  const stage = isNew ? await getStartStage(db) : await getStage(db, p.text(fd, "stage_id"));
  const nextFollowUp = isNew ? today() : p.date(p.text(fd, "next_follow_up"), "Next follow-up date");
  if (!stage.is_closed && !nextFollowUp) {
    throw new p.InputError(`Every open lead needs a next follow-up date. "${stage.label}" is an open stage.`);
  }
  const addedBy = p.oneOf(p.text(fd, "added_by"), keys(ADDED_BY), "person");
  const lead = {
    // Left out when the form has none: the database keeps the old value, or Danish for a new lead.
    ...(addedBy ? { added_by: addedBy } : {}),
    name: p.required(fd, "name", "Name", 200),
    business_name: p.text(fd, "business_name", 200),
    email: p.email(p.text(fd, "email", 320)),
    website: p.url(p.text(fd, "website", 500), "Website"),
    linkedin: p.url(p.text(fd, "linkedin", 500), "LinkedIn"),
    instagram: p.text(fd, "instagram", 300),
    country: p.oneOf(p.text(fd, "country"), COUNTRIES.map((c) => c.code), "country"),
    industry_id: p.uuid(p.text(fd, "industry_id")),
    source: p.oneOf(p.text(fd, "source"), keys(LEAD_SOURCES), "source") as LeadSource | null,
    stage_id: stage.id,
    quiet_reason_id: stage.needs_quiet_reason ? p.uuid(p.text(fd, "quiet_reason_id")) : null,
    next_follow_up: stage.is_closed ? null : nextFollowUp,
    audit_status: p.oneOf(p.text(fd, "audit_status"), keys(AUDIT_STATUSES), "audit status") as AuditStatus | null,
    audit_link: p.url(p.text(fd, "audit_link", 500), "Audit link"),
    profile_summary: p.text(fd, "profile_summary", 10000),
    conversation_summary: p.text(fd, "conversation_summary", 10000),
  };
  if (!lead.source) throw new p.InputError("Source is required.");
  return { ...lead, source: lead.source };
}

export async function createLead(_prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  let id: string;
  try {
    const lead = await parseLead(db, fd, true);
    const { data, error } = await db.from("leads").insert(lead).select("id").single();
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
    id = data.id;
  } catch (e) {
    return fail(fd, e);
  }
  redirect(`/crm/leads/${id}`);
}

export async function updateLead(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const lead = await parseLead(db, fd, false);
    const { error } = await db.from("leads").update(lead).eq("id", id);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(fd, e);
  }
  refresh();
  return { ok: true };
}

export async function deleteLead(id: string) {
  const db = await crmDb();
  const { error } = await db.from("leads").delete().eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
  redirect("/crm/leads");
}

// Activities ---------------------------------------------------------------------

/** Logs an activity. Can also move the lead to a new stage and set the next follow-up date in the same step. */
export async function addActivity(leadId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const type = p.oneOf(p.text(fd, "type"), keys(ACTIVITY_TYPES), "activity type") as ActivityType | null;
    if (!type) throw new p.InputError("Pick an activity type.");
    const when = p.text(fd, "occurred_at");
    if (when && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) throw new p.InputError("Date is not valid.");
    const note = p.text(fd, "note", 1000);
    const nextFollowUp = p.date(p.text(fd, "next_follow_up"), "Next follow-up date");
    const stageId = p.uuid(p.text(fd, "stage_id"));

    // Update the lead first: it is the step most likely to fail a rule.
    if (nextFollowUp || stageId) {
      const { data: current } = await db.from("leads").select("stage_id, next_follow_up").eq("id", leadId).single();
      if (!current) throw new p.InputError("Lead not found.");
      const stage = await getStage(db, stageId ?? current.stage_id);
      const followUp = nextFollowUp ?? current.next_follow_up;
      if (!stage.is_closed && !followUp) {
        throw new p.InputError(`"${stage.label}" is an open stage, so set a next follow-up date.`);
      }
      const { error } = await db
        .from("leads")
        .update({ stage_id: stage.id, next_follow_up: followUp })
        .eq("id", leadId);
      if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
    }

    const { error } = await db.from("activities").insert({
      lead_id: leadId,
      type,
      note,
      ...(when ? { occurred_at: localInputToIso(when) } : {}),
    });
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(fd, e);
  }
  refresh();
  return { ok: true };
}

export async function deleteActivity(id: string) {
  const db = await crmDb();
  const { error } = await db.from("activities").delete().eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

// Deals ---------------------------------------------------------------------------

export async function saveDeal(
  leadId: string,
  dealId: string | null,
  _prev: FormState,
  fd: FormData,
): Promise<FormState> {
  const db = await crmDb();
  try {
    if (!dealId) {
      const { count } = await db
        .from("activities")
        .select("id", { count: "exact", head: true })
        .eq("lead_id", leadId)
        .eq("type", "call");
      if (!count) throw new p.InputError("Deals are created after a call. Log the call first.");
    }
    const status = (p.oneOf(p.text(fd, "status"), keys(DEAL_STATUSES), "status") ?? "open") as DealStatus;
    const careRetainer = fd.get("care_retainer") === "on";
    const currency = p.oneOf(p.text(fd, "currency"), CURRENCIES, "currency") ?? "USD";
    const deal: TablesInsert<"deals"> = {
      lead_id: leadId,
      offer_id: p.uuid(p.text(fd, "offer_id")),
      value: p.money(p.text(fd, "value"), "Value"),
      currency,
      proposal_link: p.url(p.text(fd, "proposal_link", 500), "Proposal link"),
      proposal_sent_on: p.date(p.text(fd, "proposal_sent_on"), "Proposal sent date"),
      status,
      lost_reason_id: status === "lost" ? p.uuid(p.text(fd, "lost_reason_id")) : null,
      care_retainer: careRetainer,
      care_retainer_monthly: careRetainer ? p.money(p.text(fd, "care_retainer_monthly"), "Monthly value") : null,
      close_date: p.date(p.text(fd, "close_date"), "Close date"),
    };
    const { error } = dealId
      ? await db.from("deals").update(deal).eq("id", dealId).eq("lead_id", leadId)
      : await db.from("deals").insert(deal);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(fd, e);
  }
  refresh();
  return { ok: true };
}

export async function deleteDeal(id: string) {
  const db = await crmDb();
  const { error } = await db.from("deals").delete().eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}

// Editable lists ---------------------------------------------------------------------
// Stages are fixed (2 Dec 2026): they can't be added, renamed, reordered or archived here.

const LISTS: OptionList[] = ["industry", "quiet_reason", "offer", "lost_reason"];
const FIXED = "Stages are fixed and can't be changed in Settings.";

export async function createOption(list: OptionList, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!LISTS.includes(list)) return { error: list === "stage" ? FIXED : "Unknown list." };
  const db = await crmDb();
  try {
    const label = p.required(fd, "label", "Name", 100);
    const { data: last } = await db
      .from("crm_options")
      .select("position")
      .eq("list", list)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await db.from("crm_options").insert({ list, label, position: (last?.position ?? 0) + 10 });
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(fd, e);
  }
  refresh();
  return { ok: true };
}

export async function updateOption(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const db = await crmDb();
  try {
    const { data: option } = await db.from("crm_options").select("list").eq("id", id).single();
    if (!option) return { error: "Option not found." };
    if (option.list === "stage") return { error: FIXED };
    const label = p.required(fd, "label", "Name", 100);
    const { error } = await db.from("crm_options").update({ label }).eq("id", id);
    if (error) return { error: dbErrorMessage(error), values: p.formValues(fd) };
  } catch (e) {
    return fail(fd, e);
  }
  refresh();
  return { ok: true };
}

export async function moveOption(id: string, direction: "up" | "down") {
  const db = await crmDb();
  const { data: option } = await db.from("crm_options").select("*").eq("id", id).single();
  if (!option) return;
  if (option.list === "stage") throw new Error(FIXED);
  const { data: siblings } = await db
    .from("crm_options")
    .select("id, position")
    .eq("list", option.list)
    .order("position")
    .order("label");
  if (!siblings) return;
  const i = siblings.findIndex((s) => s.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= siblings.length) return;
  [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
  // Rewrite positions in steps of 10 so there is always room.
  await Promise.all(
    siblings.map((s, index) => db.from("crm_options").update({ position: (index + 1) * 10 }).eq("id", s.id)),
  );
  refresh();
}

export async function setOptionArchived(id: string, archived: boolean) {
  const db = await crmDb();
  const { data: option } = await db.from("crm_options").select("list").eq("id", id).single();
  if (option?.list === "stage") throw new Error(FIXED);
  const { error } = await db.from("crm_options").update({ archived }).eq("id", id);
  if (error) throw new Error(dbErrorMessage(error));
  refresh();
}
