import { checkPortalSecret } from "@/features/portal/guard";
import { login } from "@/features/portal/login";
import { clientIp, handle, readFields } from "@/features/portal/request";

export function POST(request: Request) {
  return handle(async () => {
    const refused = checkPortalSecret(request);
    if (refused) return refused;
    const fields = await readFields(request, ["username", "passcode"]);
    if (fields instanceof Response) return fields;
    return login(fields, clientIp(request));
  });
}
