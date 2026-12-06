import { requirePortalSession } from "@/features/portal/guard";
import { listProjects } from "@/features/portal/projects";
import { handle } from "@/features/portal/request";

export function GET(request: Request) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    return listProjects(session);
  });
}
