import { changePasscode } from "@/features/portal/account";
import { requirePortalSession } from "@/features/portal/guard";
import { handle, readFields } from "@/features/portal/request";

export function POST(request: Request) {
  return handle(async () => {
    const session = await requirePortalSession(request);
    if (session instanceof Response) return session;
    const fields = await readFields(request, ["current", "next"]);
    if (fields instanceof Response) return fields;
    return changePasscode(session, fields);
  });
}
