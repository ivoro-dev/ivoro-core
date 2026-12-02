"use server";

import { refresh } from "next/cache";
import { formatDate } from "@/lib/dates";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { parseCoreUpdate, UpdateParseError } from "./core-update";
import { crmDb, dbErrorMessage } from "./db";
import { linkedinSlug } from "./capture/extract";
import * as p from "./parse";
import { ACTIVITY_TYPES, AUDIT_STATUSES } from "./constants";

export type UpdateState = {
  ok?: boolean;
  error?: string;
  /** What was changed, one item per change. */
  applied?: string[];
  leadId?: string;
  leadName?: string;
  /** The pasted text, kept on error so it isn't lost. */
  text?: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Applies a CORE-UPDATE block from the outreach chat. Finds the lead from the block's
 * `lead:` line (id, or LinkedIn URL as a fallback). When `expectedLeadId` is set (the box
 * on a lead page), the block must be for that lead.
 */
export async function applyCoreUpdate(
  expectedLeadId: string | null,
  _prev: UpdateState,
  fd: FormData,
): Promise<UpdateState> {
  const text = typeof fd.get("block") === "string" ? (fd.get("block") as string).slice(0, 30_000) : "";
  const fail = (error: string): UpdateState => ({ error, text });

  let block;
  try {
    block = parseCoreUpdate(text);
  } catch (e) {
    if (e instanceof UpdateParseError) return fail(e.message);
    throw e;
  }

  const db = await crmDb();

  // Find the lead.
  const ref = block.lead.replace(/[<>]/g, "").trim();
  let leadQuery = db.from("leads").select("*");
  if (UUID_RE.test(ref)) leadQuery = leadQuery.eq("id", ref);
  else {
    const slug = linkedinSlug(ref);
    if (!slug) return fail(`"lead: ${ref}" is not a lead id. Use the id from the prospect card.`);
    leadQuery = leadQuery.ilike("linkedin", `%linkedin.com/in/${slug.replace(/[%_\\]/g, "\\$&")}%`);
  }
  const { data: matches, error: findError } = await leadQuery.limit(2);
  if (findError) return fail(dbErrorMessage(findError));
  if (!matches?.length) return fail(`No lead found for "${ref}".`);
  if (matches.length > 1) return fail(`More than one lead matches "${ref}". Use the lead id instead.`);
  const lead = matches[0];
  if (expectedLeadId && lead.id !== expectedLeadId) {
    return fail(`This block is for ${lead.name}, not this lead. Paste it on the Apply update page instead.`);
  }

  // Resolve labels against the editable lists.
  const { data: optionRows } = await db.from("crm_options").select("*").in("list", ["stage", "quiet_reason"]);
  const opts = optionRows ?? [];
  const find = (list: string, labelText: string) =>
    opts.find((o) => o.list === list && !o.archived && o.label.toLowerCase() === labelText.trim().toLowerCase());

  const applied: string[] = [];
  let stage = opts.find((o) => o.id === lead.stage_id);
  if (block.stage) {
    const next = find("stage", block.stage);
    if (!next) {
      const names = opts.filter((o) => o.list === "stage" && !o.archived).map((o) => o.label);
      return fail(`Unknown stage "${block.stage}". Stages: ${names.join(", ")}.`);
    }
    if (next.id !== lead.stage_id) applied.push(`Stage: ${stage?.label ?? "?"} → ${next.label}`);
    stage = next;
  }
  if (!stage) return fail("The lead's current stage is missing.");

  let quietReasonId = lead.quiet_reason_id;
  if (block.quietReason) {
    const qr = find("quiet_reason", block.quietReason);
    if (!qr) {
      const names = opts.filter((o) => o.list === "quiet_reason" && !o.archived).map((o) => o.label);
      return fail(`Unknown quiet reason "${block.quietReason}". Use: ${names.join(", ")}.`);
    }
    if (!stage.needs_quiet_reason) return fail(`"${stage.label}" doesn't take a quiet reason. Remove quiet_reason.`);
    quietReasonId = qr.id;
    if (qr.id !== lead.quiet_reason_id) applied.push(`Quiet reason: ${qr.label}`);
  }
  if (!stage.needs_quiet_reason) quietReasonId = null;

  let nextFollowUp = block.nextFollowUp === undefined ? lead.next_follow_up : block.nextFollowUp;
  if (stage.is_closed) nextFollowUp = null;
  else if (!nextFollowUp) {
    return fail(`"${stage.label}" is an open stage, so the block needs next_follow_up (a date).`);
  }
  if (!stage.is_closed && nextFollowUp !== lead.next_follow_up) applied.push(`Next follow-up: ${formatDate(nextFollowUp)}`);

  const update: TablesUpdate<"leads"> = {
    stage_id: stage.id,
    quiet_reason_id: quietReasonId,
    next_follow_up: nextFollowUp,
  };
  try {
    if (block.conversationSummary !== undefined) {
      update.conversation_summary = block.conversationSummary;
      applied.push("Conversation summary updated");
    }
    if (block.auditStatus) {
      update.audit_status = block.auditStatus;
      applied.push(`Audit: ${AUDIT_STATUSES[block.auditStatus]}`);
    }
    if (block.auditLink) {
      update.audit_link = p.url(block.auditLink, "audit_link");
      applied.push("Audit link set");
    }
    if (block.email) {
      update.email = p.email(block.email);
      applied.push(`Email: ${update.email}`);
    }
    if (block.website) {
      update.website = p.url(block.website, "website");
      applied.push("Website set");
    }
    if (block.instagram) {
      update.instagram = block.instagram.slice(0, 300);
      applied.push("Instagram set");
    }
  } catch (e) {
    if (e instanceof p.InputError) return fail(e.message);
    throw e;
  }

  const { error: updateError } = await db.from("leads").update(update).eq("id", lead.id);
  if (updateError) return fail(dbErrorMessage(updateError));

  if (block.activities.length) {
    // A millisecond apart, so they keep the block's order in the timeline.
    const base = Date.now() - block.activities.length;
    const { error } = await db.from("activities").insert(
      block.activities.map((a, i) => ({
        lead_id: lead.id,
        type: a.type,
        note: a.note,
        occurred_at: new Date(base + i).toISOString(),
      })),
    );
    if (error) {
      return {
        error: `Lead updated, but the activities failed: ${dbErrorMessage(error)}. Log them by hand.`,
        text,
        leadId: lead.id,
        leadName: lead.name,
      };
    }
    for (const a of block.activities) applied.push(`Logged: ${ACTIVITY_TYPES[a.type]}${a.note ? ` (${a.note})` : ""}`);
  }

  refresh();
  return {
    ok: true,
    applied: applied.length ? applied : ["Nothing changed: the block matched what's already saved."],
    leadId: lead.id,
    leadName: lead.name,
  };
}
