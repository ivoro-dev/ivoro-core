import { requirePortalSession } from "@/features/portal/guard";
import { handle } from "@/features/portal/request";
import { markNeedSent } from "@/features/portal/requests";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    return markNeedSent(session, (await params).id);
  });
}
