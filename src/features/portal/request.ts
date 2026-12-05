import "server-only";
import { portalError } from "./errors";

// Shared by the /api/portal/* route files.

const MAX_BODY = 10_000;
const MAX_FIELD: Record<string, number> = { username: 100 };

const badRequest = () => portalError(400, "bad_request", "Something in that form was missing or not valid.");

/** The named text fields of a JSON body, or a 400. */
export async function readFields<K extends string>(
  request: Request,
  names: readonly K[],
): Promise<Record<K, string> | Response> {
  const text = await request.text();
  if (text.length > MAX_BODY) return badRequest();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return badRequest();
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return badRequest();

  const fields = {} as Record<K, string>;
  for (const name of names) {
    const value = (body as Record<string, unknown>)[name];
    if (typeof value !== "string" || !value || value.length > (MAX_FIELD[name] ?? 1000)) return badRequest();
    fields[name] = value;
  }
  return fields;
}

/** The visitor's IP as the portal server saw it. Trusted only because the route has checked the portal secret. */
export function clientIp(request: Request) {
  return request.headers.get("x-portal-client-ip")?.trim().slice(0, 64) || "unknown";
}

/** Turns a thrown error into the portal's error shape, without its details. */
export async function handle(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (e) {
    console.error("[api/portal]", e);
    return portalError(500, "server_error", "Something went wrong. Please try again.");
  }
}
