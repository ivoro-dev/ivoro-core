"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import type { FormState } from "@/features/crm/types";
import {
  MILESTONE_STATUSES,
  MILESTONE_STATUS_LABEL,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABEL,
} from "../projects";

export type MilestoneValues = {
  title: string;
  scope: string;
  amount: string;
  currency: string;
  status: string;
  payment_status: string;
  payment_url: string;
  due_on: string;
  paid_on: string;
};

/** Add (no `initial`) or edit one milestone. Marking it paid without a date uses today. */
export function MilestoneForm({
  action,
  initial,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: MilestoneValues;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // React clears an uncontrolled form after its action finishes, so a new milestone starts empty again.
  const v = (key: keyof MilestoneValues) => state.values?.[key] ?? initial?.[key] ?? (key === "currency" ? "USD" : "");
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Title" className="sm:col-span-2">
          <input name="title" required maxLength={200} defaultValue={v("title")} className={inputClass} />
        </Field>
        <Field label="Amount">
          <input name="amount" inputMode="decimal" placeholder="0.00" defaultValue={v("amount")} className={inputClass} />
        </Field>
        <Field label="Currency">
          <input name="currency" maxLength={3} defaultValue={v("currency")} className={`${inputClass} uppercase`} />
        </Field>
        <Field label="Scope" hint="What the client gets at this step." className="sm:col-span-4">
          <textarea name="scope" rows={3} maxLength={5000} defaultValue={v("scope")} className={inputClass} />
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={v("status") || "planned"} className={inputClass}>
            {MILESTONE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {MILESTONE_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Due date">
          <input name="due_on" type="date" defaultValue={v("due_on")} className={inputClass} />
        </Field>
        <Field label="Payment">
          <select name="payment_status" defaultValue={v("payment_status") || "unpaid"} className={inputClass}>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PAYMENT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Paid date" hint="Only used when Payment is Paid. Empty means today.">
          <input name="paid_on" type="date" defaultValue={v("paid_on")} className={inputClass} />
        </Field>
        <Field label="Payment link" className="sm:col-span-4">
          <input name="payment_url" maxLength={2000} defaultValue={v("payment_url")} className={inputClass} />
        </Field>
      </div>
      <FormMessage state={state} />
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          {initial ? "Save milestone" : "Add milestone"}
        </Button>
      </div>
    </form>
  );
}
