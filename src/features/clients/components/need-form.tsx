"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import type { FormState } from "@/features/crm/types";

export type NeedValues = { title: string; details: string; due_on: string };

/** Add (no `initial`) or edit one thing we need from the client. */
export function NeedForm({
  action,
  initial,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: NeedValues;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (key: keyof NeedValues) => state.values?.[key] ?? initial?.[key] ?? "";
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="What we need" className="sm:col-span-2">
          <input name="title" required maxLength={200} defaultValue={v("title")} className={inputClass} />
        </Field>
        <Field label="Due date">
          <input name="due_on" type="date" defaultValue={v("due_on")} className={inputClass} />
        </Field>
        <Field label="Details" hint="Tell the client exactly what to send and how." className="sm:col-span-3">
          <textarea name="details" rows={3} maxLength={5000} defaultValue={v("details")} className={inputClass} />
        </Field>
      </div>
      <FormMessage state={state} />
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          {initial ? "Save" : "Add request"}
        </Button>
      </div>
    </form>
  );
}
