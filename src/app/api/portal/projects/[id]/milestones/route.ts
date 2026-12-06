import { requirePortalSession } from "@/features/portal/guard";
import { getMilestones } from "@/features/portal/projects";
import { handle } from "@/features/portal/request";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    return getMilestones(session, (await params).id);
  });
}
