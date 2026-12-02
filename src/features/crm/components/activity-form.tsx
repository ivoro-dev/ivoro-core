"use client";

import { useActionState } from "react";
import { Button, Field, FormMessage, inputClass } from "@/components/ui/form";
import { ACTIVITY_TYPES } from "../constants";
import type { CrmOption, FormState } from "../types";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

/** Log a touch. Optionally move the stage and set the next follow-up in the same step. */
export function ActivityForm({
  action,
  stages,
  currentStageId,
  suggestedFollowUp,
}: {
  action: Action;
  stages: CrmOption[];
  currentStageId: string;
  suggestedFollowUp: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = (key: string, fallback = "") => state.values?.[key] ?? fallback;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <select name="type" defaultValue={v("type", "follow_up")} className={inputClass}>
            {Object.entries(ACTIVITY_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="When" hint="Leave empty for now">
          <input name="occurred_at" type="datetime-local" defaultValue={v("occurred_at")} className={inputClass} />
        </Field>
      </div>
      <Field label="Note">
        <input name="note" maxLength={1000} defaultValue={v("note")} placeholder="One line" className={inputClass} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Move to stage">
          <select name="stage_id" defaultValue={v("stage_id")} className={inputClass}>
            <option value="">Keep current</option>
            {stages
              .filter((s) => !s.archived && s.id !== currentStageId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Next follow-up" hint={`Suggested: ${suggestedFollowUp}`}>
          <input name="next_follow_up" type="date" defaultValue={v("next_follow_up")} className={inputClass} />
        </Field>
      </div>
      <FormMessage state={state} />
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          Log activity
        </Button>
      </div>
    </form>
  );
}
