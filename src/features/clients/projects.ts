// Pure helpers for the project and milestone forms (no database, no session).
import { InputError } from "@/features/crm/parse";

export const PROJECT_STATUSES = ["planning", "active", "paused", "done"] as const;
export const MILESTONE_STATUSES = ["planned", "in_progress", "awaiting_approval", "approved"] as const;
export const PAYMENT_STATUSES = ["unpaid", "invoiced", "paid"] as const;

export const PROJECT_STATUS_LABEL = { planning: "Planning", active: "Active", paused: "Paused", done: "Done" } as const;
export const MILESTONE_STATUS_LABEL = {
  planned: "Planned",
  in_progress: "In progress",
  awaiting_approval: "Awaiting approval",
  approved: "Approved",
} as const;
export const PAYMENT_STATUS_LABEL = { unpaid: "Unpaid", invoiced: "Invoiced", paid: "Paid" } as const;

/** "1,250.50" to 125050. Whole cents only. */
export function toCents(value: string | null, label: string): number {
  if (!value) return 0;
  const clean = value.replace(/,/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) throw new InputError(`${label} must be a number with at most 2 decimals.`);
  const cents = Math.round(Number(clean) * 100);
  if (!Number.isSafeInteger(cents) || cents > 2_000_000_000) throw new InputError(`${label} is too large.`);
  return cents;
}

/** 125050 to "1250.50". */
export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** The database ties a paid date to "paid": a paid milestone needs a date, any other must have none. */
export function paidOn(status: (typeof PAYMENT_STATUSES)[number], entered: string | null, today: string): string | null {
  return status === "paid" ? (entered ?? today) : null;
}
