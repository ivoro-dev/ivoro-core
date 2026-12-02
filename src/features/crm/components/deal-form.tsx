"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import { CURRENCIES, DEAL_STATUSES } from "../constants";
import type { CrmOption, Deal, FormState } from "../types";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

function choices(options: CrmOption[], current?: string | null) {
  return options.filter((o) => !o.archived || o.id === current);
}

export function DealForm({
  action,
  offers,
  lostReasons,
  deal,
}: {
  action: Action;
  offers: CrmOption[];
  lostReasons: CrmOption[];
  deal?: Deal;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (key: keyof Deal) => {
    const fromState = state.values?.[key];
    if (fromState !== undefined) return fromState;
    const val = deal?.[key];
    return val === null || val === undefined ? "" : String(val);
  };
  const [status, setStatus] = useState(v("status") || "open");
  const [retainer, setRetainer] = useState(deal?.care_retainer ?? false);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Offer">
          <select name="offer_id" defaultValue={v("offer_id") || offers.find((o) => !o.archived)?.id} className={inputClass}>
            <option value="">—</option>
            {choices(offers, deal?.offer_id).map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Value">
          <input name="value" inputMode="decimal" defaultValue={v("value")} className={inputClass} />
        </Field>
        <Field label="Currency">
          <select name="currency" defaultValue={v("currency") || "USD"} className={inputClass}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Proposal link" className="sm:col-span-2">
          <input name="proposal_link" defaultValue={v("proposal_link")} className={inputClass} />
        </Field>
        <Field label="Proposal sent">
          <input name="proposal_sent_on" type="date" defaultValue={v("proposal_sent_on")} className={inputClass} />
        </Field>
        <Field label="Status">
          <select name="status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
            {Object.entries(DEAL_STATUSES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {status === "lost" && (
          <Field label="Lost reason">
            <select name="lost_reason_id" defaultValue={v("lost_reason_id")} className={inputClass}>
              <option value="">—</option>
              {choices(lostReasons, deal?.lost_reason_id).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Close date">
          <input name="close_date" type="date" defaultValue={v("close_date")} className={inputClass} />
        </Field>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            name="care_retainer"
            checked={retainer}
            onChange={(e) => setRetainer(e.target.checked)}
            className="accent-(--accent)"
          />
          Care retainer
        </label>
        {retainer && (
          <Field label="Monthly value">
            <input
              name="care_retainer_monthly"
              inputMode="decimal"
              defaultValue={v("care_retainer_monthly")}
              className={inputClass}
            />
          </Field>
        )}
      </div>
      <FormMessage state={state} />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="solid" pending={pending}>
          {deal ? "Save deal" : "Add deal"}
        </Button>
        <span aria-live="polite" className={`text-sm text-success transition-opacity ${state.ok && !pending ? "opacity-100" : "opacity-0"}`}>Saved</span>
      </div>
    </form>
  );
}
