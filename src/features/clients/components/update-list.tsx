import { Button, Card, Chip } from "@/components/ui/form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import type { FormState } from "@/features/crm/types";
import { formatDateTime } from "@/lib/dates";
import type { ProjectUpdate } from "../queries";
import { UpdateForm } from "./update-form";

type Actions = {
  update: (updateId: string, prev: FormState, fd: FormData) => Promise<FormState>;
  publish: (updateId: string) => Promise<void>;
  unpublish: (updateId: string) => Promise<void>;
  remove: (updateId: string) => Promise<void>;
};

export function UpdateList({ updates, actions }: { updates: ProjectUpdate[]; actions: Actions }) {
  return (
    <ul className="flex flex-col gap-3">
      {updates.map((u) => (
        <li key={u.id}>
          <Card className="p-4 sm:p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Chip tone={u.published_at ? "success" : "neutral"}>{u.published_at ? "Published" : "Draft"}</Chip>
              <span className="text-xs text-muted">
                {u.published_at ? formatDateTime(u.published_at) : `Written ${formatDateTime(u.created_at)}`}
              </span>
              <form action={(u.published_at ? actions.unpublish : actions.publish).bind(null, u.id)} className="ml-auto">
                <Button type="submit" variant={u.published_at ? "secondary" : "solid"} className="px-3 py-1 text-xs">
                  {u.published_at ? "Unpublish" : "Publish"}
                </Button>
              </form>
            </div>
            <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm">{u.body}</p>
            <details className="group mt-3 text-sm">
              <summary className="cursor-pointer list-none text-muted hover:text-foreground">
                <span className="group-open:hidden">Edit</span>
                <span className="hidden group-open:inline">Close</span>
              </summary>
              <div className="mt-4 flex flex-col gap-4">
                <UpdateForm action={actions.update.bind(null, u.id)} initial={u.body} />
                <div className="flex justify-end border-t border-border pt-3">
                  <ConfirmButton
                    action={actions.remove.bind(null, u.id)}
                    label="Delete update"
                    confirmLabel="Yes, delete"
                    message={u.published_at ? "It disappears from the client's portal." : undefined}
                  />
                </div>
              </div>
            </details>
          </Card>
        </li>
      ))}
    </ul>
  );
}
