// The error shape of ../client_portal/docs/PORTAL-API.md.
// `message` is shown to the client as it is, so keep it plain.

export function portalError(status: number, code: string, message: string, extra?: Record<string, string>) {
  return Response.json({ error: { code, message, ...extra } }, { status });
}
