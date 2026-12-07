import { requirePortalSession } from "@/features/portal/guard";
import { handle } from "@/features/portal/request";
import { downloadFile } from "@/features/portal/requests";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    return downloadFile(session, (await params).id);
  });
}
