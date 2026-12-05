import { logout } from "@/features/portal/account";
import { requirePortalSession } from "@/features/portal/guard";
import { handle } from "@/features/portal/request";

export function POST(request: Request) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    return logout(session);
  });
}
