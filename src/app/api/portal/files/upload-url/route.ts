import { requirePortalSession } from "@/features/portal/guard";
import { handle, readJson } from "@/features/portal/request";
import { startUpload } from "@/features/portal/requests";

export function POST(request: Request) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    const body = await readJson(request);
    if (body instanceof Response) return body;
    return startUpload(session, body);
  });
}
