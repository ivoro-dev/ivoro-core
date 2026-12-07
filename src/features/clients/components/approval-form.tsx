"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import type { FormState } from "@/features/crm/types";

export type ApprovalValues = { title: string; details: string; link_url: string; milestone_id: string };

/** Request (no `initial`) or edit a pending approval. Attaching a file comes with M3.3 (files). */
export function ApprovalForm({
  action,
  milestones,
  initial,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  milestones: { id: string; title: string }[];
  initial?: ApprovalValues;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (key: keyof ApprovalValues) => state.values?.[key] ?? initial?.[key] ?? "";
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What to approve" className="sm:col-span-2">
          <input name="title" required maxLength={200} defaultValue={v("title")} className={inputClass} />
        </Field>
        <Field label="Details" hint="What the client is looking at and what happens after they approve." className="sm:col-span-2">
          <textarea name="details" rows={3} maxLength={5000} defaultValue={v("details")} className={inputClass} />
        </Field>
        <Field label="Link" hint="A preview, design or document.">
          <input name="link_url" maxLength={2000} defaultValue={v("link_url")} className={inputClass} />
        </Field>
        <Field label="Milestone">
          <select name="milestone_id" defaultValue={v("milestone_id")} className={inputClass}>
            <option value="">None</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <FormMessage state={state} />
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          {initial ? "Save" : "Request approval"}
        </Button>
      </div>
    </form>
  );
}
