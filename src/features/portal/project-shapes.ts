import type { Database } from "@/lib/supabase/database.types";

// Database rows to the JSON of PORTAL-API.md. Pure, so it is tested without a database.

type Tables = Database["public"]["Tables"];
export type ProjectRow = Tables["projects"]["Row"];
export type MilestoneRow = Tables["milestones"]["Row"];
export type UpdateRow = Tables["updates"]["Row"];

export const toProject = (p: ProjectRow) => ({
  id: p.id,
  name: p.name,
  status: p.status,
  phase: p.phase,
  nextStep: p.next_step,
  startedOn: p.started_on,
  targetDate: p.target_date,
});

export const toMilestone = (m: MilestoneRow) => ({
  id: m.id,
  position: m.position,
  title: m.title,
  scope: m.scope,
  amountCents: m.amount_cents,
  currency: m.currency,
  status: m.status,
  paymentStatus: m.payment_status,
  paymentUrl: m.payment_url,
  dueOn: m.due_on,
  paidOn: m.paid_on,
});

export const toUpdate = (u: UpdateRow) => ({ id: u.id, body: u.body, publishedAt: u.published_at });

/** The first milestone, in order, that is not approved yet; null when there are none or all are approved. */
export function currentMilestone(milestones: MilestoneRow[]) {
  return [...milestones].sort((a, b) => a.position - b.position).find((m) => m.status !== "approved") ?? null;
}
