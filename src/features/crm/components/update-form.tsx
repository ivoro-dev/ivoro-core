"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, FormMessage, inputClass } from "@/components/ui/form";
import type { UpdateState } from "../update-actions";

type Action = (prev: UpdateState, fd: FormData) => Promise<UpdateState>;

/** Paste box for the chat's CORE-UPDATE block. */
export function UpdateForm({ action, showLeadLink = false }: { action: Action; showLeadLink?: boolean }) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <textarea
        key={state.ok ? `ok-${state.leadId}-${state.applied?.length}` : "draft"}
        name="block"
        rows={8}
        required
        defaultValue={state.ok ? "" : state.text}
        placeholder={"CORE-UPDATE\nlead: ...\nstage: Conversing\nnext_follow_up: 2026-12-03\nactivity: reply_received | ...\nconversation_summary: ...\nEND"}
        className={`${inputClass} font-mono text-xs leading-relaxed`}
      />
      <FormMessage state={state} />
      {state.ok && state.applied && (
        <div role="status" className="rounded-[10px] border border-success/40 bg-success/8 px-3.5 py-3 text-sm">
          <p className="font-semibold text-foreground">
            Applied to 
            {showLeadLink && state.leadId ? (
              <Link href={`/crm/leads/${state.leadId}`} className="underline">
                {state.leadName}
              </Link>
            ) : (
              state.leadName
            )}
          </p>
          <ul className="mt-1 list-disc pl-5 text-body">
            {state.applied.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <Button type="submit" variant="solid" pending={pending}>
          Apply update
        </Button>
      </div>
    </form>
  );
}
