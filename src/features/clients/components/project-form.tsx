"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import type { FormState } from "@/features/crm/types";
import { PROJECT_STATUSES, PROJECT_STATUS_LABEL } from "../projects";

type Values = {
  name: string;
  status: string;
  phase: string;
  next_step: string;
  started_on: string;
  target_date: string;
};

/** Create (no `initial`) or edit the client's one project. */
export function ProjectForm({
  action,
  initial,
  defaultName,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: Values;
  defaultName?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (key: keyof Values) => state.values?.[key] ?? initial?.[key] ?? (key === "name" ? defaultName : undefined) ?? "";
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Project name" className="sm:col-span-2">
          <input name="name" required maxLength={200} defaultValue={v("name")} className={inputClass} />
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={v("status") || "planning"} className={inputClass}>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PROJECT_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Phase" hint="Shown to the client, e.g. Design.">
          <input name="phase" maxLength={200} defaultValue={v("phase")} className={inputClass} />
        </Field>
        <Field label="Start date">
          <input name="started_on" type="date" defaultValue={v("started_on")} className={inputClass} />
        </Field>
        <Field label="Target date">
          <input name="target_date" type="date" defaultValue={v("target_date")} className={inputClass} />
        </Field>
        <Field label="Next step" hint="Shown to the client, in plain words." className="sm:col-span-3">
          <textarea name="next_step" rows={2} maxLength={1000} defaultValue={v("next_step")} className={inputClass} />
        </Field>
      </div>
      <FormMessage state={state} />
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          {initial ? "Save project" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
