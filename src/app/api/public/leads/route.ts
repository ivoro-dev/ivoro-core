import { env } from "@/lib/env";
import { createWebsiteLead } from "@/features/crm/website-lead";

// Receives lead form submissions from ivoro.dev.
//
// Accepts JSON or form data with these fields:
//   name (required), email, website, need, found_via, form, page,
//   utm_source, utm_medium, utm_campaign, utm_term, utm_content,
//   consent (true/"on"), _gotcha (honeypot: leave empty, hide it from people)

const MAX_BYTES = 20_000;

function allowedOrigins() {
  const main = new URL(env.mainSiteUrl);
  const www = new URL(main);
  www.hostname = main.hostname.startsWith("www.") ? main.hostname.slice(4) : `www.${main.hostname}`;
  const extra = (process.env.LEAD_FORM_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  return new Set([main.origin, www.origin, ...extra]);
}

function cors(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  if (!origin || !allowedOrigins().has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(request: Request, body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors(request) });
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: cors(request) });
}

async function readForm(request: Request): Promise<FormData | null> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const fd = new FormData();
    for (const [k, v] of Object.entries(body)) {
      if (v === null || v === undefined) continue;
      if (k === "utm" && typeof v === "object") {
        for (const [uk, uv] of Object.entries(v)) fd.set(uk.startsWith("utm_") ? uk : `utm_${uk}`, String(uv));
      } else {
        fd.set(k, String(v));
      }
    }
    return fd;
  }
  if (type.includes("form")) return request.formData().catch(() => null);
  return null;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && !allowedOrigins().has(origin)) {
    return json(request, { error: "Origin not allowed" }, 403);
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return json(request, { error: "Submission too large" }, 413);
  }

  const fd = await readForm(request);
  if (!fd) return json(request, { error: "Send JSON or form data" }, 400);

  // Honeypot filled in: pretend it worked so bots don't retry.
  if (String(fd.get("_gotcha") ?? "").trim()) return json(request, { ok: true });

  try {
    const result = await createWebsiteLead(fd);
    if (!result.ok) return json(request, { error: result.error }, result.status);
    return json(request, { ok: true }, 201);
  } catch (e) {
    console.error("[api/public/leads]", e);
    return json(request, { error: "Could not save the submission" }, 500);
  }
}
