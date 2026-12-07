import { requirePortalSession } from "@/features/portal/guard";
import { handle, readJson } from "@/features/portal/request";
import { decideApproval } from "@/features/portal/requests";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    const body = await readJson(request);
    if (body instanceof Response) return body;
    return decideApproval(session, (await params).id, body);
  });
}
