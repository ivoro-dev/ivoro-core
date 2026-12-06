"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import type { FormState } from "@/features/crm/types";

/**
 * Write a new update (no `initial`): two buttons, Save draft and Publish.
 * Edit one (`initial`): one Save button; publishing is a separate action on the list.
 */
export function UpdateForm({
  action,
  initial,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <Field label={initial === undefined ? "New update" : "Text"} hint="Plain text. Line breaks and links are kept.">
        <textarea
          name="body"
          required
          rows={5}
          maxLength={5000}
          defaultValue={state.values?.body ?? initial ?? ""}
          className={inputClass}
        />
      </Field>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        {initial === undefined ? (
          <>
            <Button type="submit" name="intent" value="draft" pending={pending}>
              Save draft
            </Button>
            <Button type="submit" name="intent" value="publish" variant="solid" pending={pending}>
              Publish
            </Button>
          </>
        ) : (
          <Button type="submit" variant="solid" pending={pending}>
            Save
          </Button>
        )}
      </div>
    </form>
  );
}
