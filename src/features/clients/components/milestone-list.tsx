import { Button, Card, Chip } from "@/components/ui/form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import type { FormState } from "@/features/crm/types";
import { formatDate } from "@/lib/dates";
import type { Milestone } from "../queries";
import { MILESTONE_STATUS_LABEL, PAYMENT_STATUS_LABEL, fromCents } from "../projects";
import { MilestoneForm } from "./milestone-form";

type Actions = {
  update: (milestoneId: string, prev: FormState, fd: FormData) => Promise<FormState>;
  remove: (milestoneId: string) => Promise<void>;
  /** Moves a milestone one place up (-1) or down (+1). */
  move: (milestoneId: string, direction: -1 | 1) => Promise<void>;
};

export function MilestoneList({ milestones, actions }: { milestones: Milestone[]; actions: Actions }) {
  return (
    <ol className="flex flex-col gap-3">
      {milestones.map((m, i) => (
        <li key={m.id}>
          <Card className="p-4 sm:p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-xs text-muted tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1 basis-48 truncate text-sm font-semibold">{m.title}</span>
              <span className="text-sm tabular-nums">
                {fromCents(m.amount_cents)} {m.currency}
              </span>
              <Chip>{MILESTONE_STATUS_LABEL[m.status]}</Chip>
              <Chip tone={m.payment_status === "paid" ? "success" : m.payment_status === "invoiced" ? "accent" : "neutral"}>
                {PAYMENT_STATUS_LABEL[m.payment_status]}
                {m.paid_on && ` ${formatDate(m.paid_on)}`}
              </Chip>
              <span className="flex gap-1">
                <form action={actions.move.bind(null, m.id, -1)}>
                  <Button type="submit" disabled={i === 0} aria-label={`Move ${m.title} up`} className="px-2 py-1 text-xs">
                    ↑
                  </Button>
                </form>
                <form action={actions.move.bind(null, m.id, 1)}>
                  <Button type="submit" disabled={i === milestones.length - 1} aria-label={`Move ${m.title} down`} className="px-2 py-1 text-xs">
                    ↓
                  </Button>
                </form>
              </span>
            </div>
            <details className="group mt-3 text-sm">
              <summary className="cursor-pointer list-none text-muted hover:text-foreground">
                <span className="group-open:hidden">Edit</span>
                <span className="hidden group-open:inline">Close</span>
              </summary>
              <div className="mt-4 flex flex-col gap-4">
                <MilestoneForm
                  action={actions.update.bind(null, m.id)}
                  initial={{
                    title: m.title,
                    scope: m.scope ?? "",
                    amount: fromCents(m.amount_cents),
                    currency: m.currency,
                    status: m.status,
                    payment_status: m.payment_status,
                    payment_url: m.payment_url ?? "",
                    due_on: m.due_on ?? "",
                    paid_on: m.paid_on ?? "",
                  }}
                />
                <div className="flex justify-end border-t border-border pt-3">
                  <ConfirmButton
                    action={actions.remove.bind(null, m.id)}
                    label="Delete milestone"
                    confirmLabel="Yes, delete"
                    message="It disappears from the client's portal."
                  />
                </div>
              </div>
            </details>
          </Card>
        </li>
      ))}
    </ol>
  );
}
