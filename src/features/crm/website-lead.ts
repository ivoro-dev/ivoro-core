import "server-only";
import { today } from "@/lib/dates";
import { getSupabase } from "@/lib/supabase";
import * as p from "./parse";

// Website form -> CRM mapping (spec v1):
//   Name -> Name, Email -> Email, Website -> Website
//   What they need -> first Activity (type Note)
//   How they found us + Page + UTM -> Source detail
//   Source = Website, Stage = the start stage (New), consent stored with the submission.

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;

export type WebsiteLeadResult = { ok: true; leadId: string } | { ok: false; status: number; error: string };

function sourceDetail(fd: FormData) {
  const parts: string[] = [];
  const found = p.text(fd, "found_via", 300);
  const form = p.text(fd, "form", 100);
  const page = p.text(fd, "page", 500);
  if (found) parts.push(`Found via: ${found}`);
  if (form) parts.push(`Form: ${form}`);
  if (page) parts.push(`Page: ${page}`);
  const utm = UTM_KEYS.map((k) => [k, p.text(fd, k, 200)] as const).filter(([, v]) => v);
  if (utm.length) parts.push(utm.map(([k, v]) => `${k}=${v}`).join("&"));
  return parts.length ? parts.join(" | ") : null;
}

export async function createWebsiteLead(fd: FormData): Promise<WebsiteLeadResult> {
  const db = getSupabase();

  let lead;
  let need: string | null;
  try {
    lead = {
      name: p.required(fd, "name", "Name", 200),
      email: p.email(p.text(fd, "email", 320)),
      website: p.url(p.text(fd, "website", 500), "Website"),
      source: "website" as const,
      source_detail: sourceDetail(fd),
      next_follow_up: today(),
    };
    need = p.text(fd, "need", 5000);
  } catch (e) {
    if (e instanceof p.InputError) return { ok: false, status: 400, error: e.message };
    throw e;
  }

  const consentRaw = String(fd.get("consent") ?? "").toLowerCase();
  const consent = ["on", "true", "1", "yes"].includes(consentRaw);

  // Every new lead starts at the start stage (New), follow-up today.
  const { data: stage, error: stageError } = await db
    .from("crm_options")
    .select("id")
    .eq("list", "stage")
    .eq("is_start", true)
    .maybeSingle();
  if (stageError) throw new Error(stageError.message);
  if (!stage) return { ok: false, status: 500, error: "CRM has no start stage." };

  const { data: created, error } = await db
    .from("leads")
    .insert({ ...lead, stage_id: stage.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  const payload = Object.fromEntries(
    [...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("_")),
  );

  const [activity, submission] = await Promise.all([
    db.from("activities").insert({
      lead_id: created.id,
      type: "note",
      note: need ? `Website form: ${need}` : "Website form submitted",
    }),
    db.from("form_submissions").insert({ lead_id: created.id, consent, payload }),
  ]);
  if (activity.error) throw new Error(activity.error.message);
  if (submission.error) throw new Error(submission.error.message);

  return { ok: true, leadId: created.id };
}
