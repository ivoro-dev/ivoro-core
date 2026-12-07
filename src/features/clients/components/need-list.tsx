import { Button, Card, Chip } from "@/components/ui/form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import type { FormState } from "@/features/crm/types";
import { formatDate } from "@/lib/dates";
import type { Need } from "../queries";
import { NeedForm } from "./need-form";

type Actions = {
  update: (needId: string, prev: FormState, fd: FormData) => Promise<FormState>;
  setDone: (needId: string, done: boolean) => Promise<void>;
  remove: (needId: string) => Promise<void>;
};

const STATUS = {
  open: { label: "Open", tone: "neutral" },
  sent: { label: "Client says sent", tone: "accent" },
  done: { label: "Done", tone: "success" },
} as const;

export function NeedList({ needs, actions }: { needs: Need[]; actions: Actions }) {
  return (
    <ul className="flex flex-col gap-3">
      {needs.map((n) => (
        <li key={n.id}>
          <Card className="p-4 sm:p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="min-w-0 flex-1 basis-48 truncate text-sm font-semibold">{n.title}</span>
              {n.due_on && <span className="text-xs text-muted">Due {formatDate(n.due_on)}</span>}
              <Chip tone={STATUS[n.status].tone}>{STATUS[n.status].label}</Chip>
              <form action={actions.setDone.bind(null, n.id, n.status !== "done")}>
                <Button type="submit" variant={n.status === "done" ? "secondary" : "solid"} className="px-3 py-1 text-xs">
                  {n.status === "done" ? "Reopen" : "Mark done"}
                </Button>
              </form>
            </div>
            {n.details && <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm">{n.details}</p>}
            <details className="group mt-3 text-sm">
              <summary className="cursor-pointer list-none text-muted hover:text-foreground">
                <span className="group-open:hidden">Edit</span>
                <span className="hidden group-open:inline">Close</span>
              </summary>
              <div className="mt-4 flex flex-col gap-4">
                <NeedForm
                  action={actions.update.bind(null, n.id)}
                  initial={{ title: n.title, details: n.details ?? "", due_on: n.due_on ?? "" }}
                />
                <div className="flex justify-end border-t border-border pt-3">
                  <ConfirmButton action={actions.remove.bind(null, n.id)} label="Delete request" confirmLabel="Yes, delete" />
                </div>
              </div>
            </details>
          </Card>
        </li>
      ))}
    </ul>
  );
}
