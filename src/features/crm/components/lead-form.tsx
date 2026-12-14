"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import { AUDIT_STATUSES, COUNTRIES, LEAD_SOURCES } from "../constants";
import type { CrmOption, FormState, Lead, OptionsByList } from "../types";
import { AddedByField } from "./added-by-field";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/** Active options, plus the archived one this lead already uses so it still shows. */
function choices(options: CrmOption[], current?: string | null) {
  return options.filter((o) => !o.archived || o.id === current);
}

export function LeadForm({
  action,
  options,
  lead,
  submitLabel,
  defaultFollowUp,
  initial,
}: {
  action: Action;
  options: OptionsByList;
  lead?: Lead;
  submitLabel: string;
  defaultFollowUp?: string;
  /** Prefilled values for a new lead (from Capture). */
  initial?: Partial<Record<keyof Lead, string>>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (key: keyof Lead) =>
    state.values?.[key] ?? (lead?.[key] as string | null | undefined) ?? initial?.[key] ?? "";

  const isNew = !lead;
  // Every new lead starts at the start stage (New) with a follow-up of today. The server enforces it.
  const startStage = options.stage.find((s) => s.is_start);
  const [source, setSource] = useState(v("source") || "linkedin");
  const [stageId, setStageId] = useState(v("stage_id"));
  const stage = options.stage.find((s) => s.id === stageId);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-foreground">Person and business</legend>
        <Field label="Name *">
          <input name="name" required defaultValue={v("name")} className={inputClass} />
        </Field>
        <Field label="Business name">
          <input name="business_name" defaultValue={v("business_name")} className={inputClass} />
        </Field>
        <Field label="Email">
          <input name="email" type="email" defaultValue={v("email")} className={inputClass} />
        </Field>
        <Field label="Website">
          <input name="website" defaultValue={v("website")} placeholder="example.com" className={inputClass} />
        </Field>
        <Field label="LinkedIn">
          <input name="linkedin" defaultValue={v("linkedin")} placeholder="linkedin.com/in/..." className={inputClass} />
        </Field>
        <Field label="Instagram" hint="Handle or link">
          <input name="instagram" defaultValue={v("instagram")} placeholder="@handle" className={inputClass} />
        </Field>
        <Field label="Country">
          <select name="country" defaultValue={v("country")} className={inputClass}>
            <option value="">—</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Industry">
          <select name="industry_id" defaultValue={v("industry_id")} className={inputClass}>
            <option value="">—</option>
            {choices(options.industry, lead?.industry_id).map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold text-foreground">Status</legend>
        <AddedByField current={lead?.added_by} submitted={state.values?.added_by} result={state} />
        <Field label="Source *">
          <select
            name="source"
            required
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className={inputClass}
          >
            {Object.entries(LEAD_SOURCES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {isNew ? (
          <Field label="Stage" hint="Every new lead starts here.">
            <p className={inputClass}>{startStage?.label ?? "New"}</p>
          </Field>
        ) : (
        <Field label="Stage *">
          <select
            name="stage_id"
            required
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
            className={inputClass}
          >
            {choices(options.stage, lead?.stage_id).map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        )}
        {isNew && (
          <Field label="Next follow-up" hint="Today: send the first message by then.">
            <p className={inputClass}>{defaultFollowUp ?? "Today"}</p>
          </Field>
        )}
        {!isNew && stage?.needs_quiet_reason && (
          <Field label="Quiet reason">
            <select name="quiet_reason_id" defaultValue={v("quiet_reason_id")} className={inputClass}>
              <option value="">—</option>
              {choices(options.quiet_reason, lead?.quiet_reason_id).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!isNew &&
          (stage && !stage.is_closed ? (
            <Field label="Next follow-up *" hint="Every open lead needs one.">
              <input
                name="next_follow_up"
                type="date"
                required
                defaultValue={v("next_follow_up") || defaultFollowUp}
                className={inputClass}
              />
            </Field>
          ) : (
            <p className="self-end pb-2 text-sm text-muted">Closed stage: no follow-up needed.</p>
          ))}
        <Field label="Audit status">
          <select name="audit_status" defaultValue={v("audit_status")} className={inputClass}>
            <option value="">—</option>
            {Object.entries(AUDIT_STATUSES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Audit link" hint="Loom or PDF">
          <input name="audit_link" defaultValue={v("audit_link")} className={inputClass} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-3 text-sm font-semibold text-foreground">Notes</legend>
        <Field label="Profile summary" hint="Who they are and their business, from their profile or website.">
          <textarea name="profile_summary" rows={4} defaultValue={v("profile_summary")} className={inputClass} />
        </Field>
        <Field label="Conversation summary" hint="What's been said and found so far. Update after each meaningful exchange.">
          <textarea name="conversation_summary" rows={4} defaultValue={v("conversation_summary")} className={inputClass} />
        </Field>
      </fieldset>

      <FormMessage state={state} />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="solid" pending={pending}>
          {submitLabel}
        </Button>
        <span aria-live="polite" className={`text-sm text-success transition-opacity ${state.ok && !pending ? "opacity-100" : "opacity-0"}`}>Saved</span>
      </div>
    </form>
  );
}
