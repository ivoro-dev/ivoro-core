import { Card } from "@/components/ui/form";
import { formatDateTime } from "@/lib/dates";
import { describeEvent } from "../activity";
import { getClientActivity } from "../queries";

export async function ActivityList({ clientId }: { clientId: string }) {
  const events = await getClientActivity(clientId);
  return (
    <Card title="Activity" description="What the client did in the portal. Newest first, last 30." className="mt-6">
      {events.length === 0 ? (
        <p className="text-sm text-muted">Nothing yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {events.map((e) => {
            const line = describeEvent(e.type, (e.meta ?? {}) as Record<string, unknown>);
            return (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 text-sm">
                <span className={line.tone === "warn" ? "text-danger" : undefined}>{line.text}</span>
                <time dateTime={e.created_at} className="text-xs text-muted">
                  {formatDateTime(e.created_at)}
                </time>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
