import { Card, Chip } from "@/components/ui/form";
import { ConfirmButton } from "@/features/crm/components/confirm-button";
import type { FormState } from "@/features/crm/types";
import { formatDateTime } from "@/lib/dates";
import type { Approval } from "../queries";
import { ApprovalForm } from "./approval-form";

type Actions = {
  update: (approvalId: string, prev: FormState, fd: FormData) => Promise<FormState>;
  remove: (approvalId: string) => Promise<void>;
};

const STATUS = {
  pending: { label: "Waiting for client", tone: "accent" },
  approved: { label: "Approved", tone: "success" },
  changes_requested: { label: "Changes requested", tone: "danger" },
} as const;

export function ApprovalList({
  approvals,
  milestones,
  actions,
}: {
  approvals: Approval[];
  milestones: { id: string; title: string }[];
  actions: Actions;
}) {
  const milestoneTitle = new Map(milestones.map((m) => [m.id, m.title]));
  return (
    <ul className="flex flex-col gap-3">
      {approvals.map((a) => {
        const by = a.decider?.display_name || a.decider?.username;
        return (
          <li key={a.id}>
            <Card className="p-4 sm:p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="min-w-0 flex-1 basis-48 truncate text-sm font-semibold">{a.title}</span>
                {a.milestone_id && milestoneTitle.has(a.milestone_id) && (
                  <span className="text-xs text-muted">{milestoneTitle.get(a.milestone_id)}</span>
                )}
                <Chip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Chip>
              </div>
              {a.details && <p className="mt-3 line-clamp-3 whitespace-pre-line text-sm">{a.details}</p>}
              {a.link_url && (
                <a href={a.link_url} target="_blank" rel="noreferrer" className="mt-2 block truncate text-sm text-accent hover:underline">
                  {a.link_url}
                </a>
              )}
              {a.decided_at && (
                <div className="mt-3 rounded-lg border border-border bg-raised p-3 text-sm">
                  <p className="text-xs text-muted">
                    {a.status === "approved" ? "Approved" : "Changes requested"}
                    {by ? ` by ${by}` : ""} on {formatDateTime(a.decided_at)}
                  </p>
                  {a.client_note && <p className="mt-1 whitespace-pre-line">{a.client_note}</p>}
                </div>
              )}
              <details className="group mt-3 text-sm">
                <summary className="cursor-pointer list-none text-muted hover:text-foreground">
                  <span className="group-open:hidden">{a.status === "pending" ? "Edit" : "More"}</span>
                  <span className="hidden group-open:inline">Close</span>
                </summary>
                <div className="mt-4 flex flex-col gap-4">
                  {a.status === "pending" ? (
                    <ApprovalForm
                      action={actions.update.bind(null, a.id)}
                      milestones={milestones}
                      initial={{
                        title: a.title,
                        details: a.details ?? "",
                        link_url: a.link_url ?? "",
                        milestone_id: a.milestone_id ?? "",
                      }}
                    />
                  ) : (
                    <p className="text-muted">The client decided, so this can no longer be edited.</p>
                  )}
                  <div className="flex justify-end border-t border-border pt-3">
                    <ConfirmButton
                      action={actions.remove.bind(null, a.id)}
                      label="Delete approval"
                      confirmLabel="Yes, delete"
                      message="It disappears from the client's portal, with their decision."
                    />
                  </div>
                </div>
              </details>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
