"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import type { FormState } from "@/features/crm/types";

export function ClientForm({
  action,
  leads,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  leads: { id: string; name: string; business_name: string | null }[];
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name">
          <input name="name" required maxLength={200} defaultValue={state.values?.name} className={inputClass} />
        </Field>
        <Field label="Company">
          <input name="company" maxLength={200} defaultValue={state.values?.company} className={inputClass} />
        </Field>
        <Field label="CRM lead">
          {/* The key re-applies the picked lead after an error resets the form. */}
          <select key={state.values?.lead_id} name="lead_id" defaultValue={state.values?.lead_id ?? ""} className={inputClass}>
            <option value="">Not linked</option>
            {leads.map((lead) => (
              <option key={lead.id} value={lead.id}>
                {lead.business_name ? `${lead.name}, ${lead.business_name}` : lead.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <FormMessage state={state} />
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          Add client
        </Button>
      </div>
    </form>
  );
}
