"use client";

import { useActionState } from "react";
import { Button, Card, FormMessage } from "@/components/ui/form";
import { CopyButton } from "@/features/crm/components/copy-button";
import type { LoginState } from "../actions";

/** Shown on /clients while no demo client exists. The passcode comes back once, like any new login. */
export function DemoCard({ create }: { create: () => Promise<LoginState> }) {
  const [state, action, pending] = useActionState<LoginState>(create, {});
  return (
    <Card title="Demo client" description="A sample client with made-up data, for sales calls. It is labelled Demo and never mixed up with a real one.">
      {state.passcode && (
        <div role="status" className="mb-4 flex flex-col gap-3 rounded-xl border border-accent/50 bg-raised p-4">
          <p className="text-sm text-body">
            Demo login created. Username <code className="font-mono">{state.username}</code>. Copy the passcode now, it is shown only once.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <code className="font-mono text-lg break-all text-foreground select-all">{state.passcode}</code>
            <CopyButton key={state.passcode} text={state.passcode} label="Copy passcode" variant="primary" />
          </div>
        </div>
      )}
      <FormMessage state={state} />
      <form action={action} className="mt-3">
        <Button type="submit" variant="solid" pending={pending}>
          Create demo client
        </Button>
      </form>
    </Card>
  );
}
