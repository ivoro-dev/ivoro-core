"use server";

import { COUNTRIES } from "../constants";
import { crmDb } from "../db";
import { cleanProfileText } from "./clean";
import { extractContacts, linkedinSlug, websiteInText } from "./extract";
import { AiError, parseProspect } from "./ai";

/** Field values for the lead form, as strings (what the form shows). */
export type CaptureDraft = Partial<
  Record<
    | "name"
    | "business_name"
    | "email"
    | "website"
    | "linkedin"
    | "instagram"
    | "country"
    | "industry_id"
    | "source"
    | "profile_summary",
    string
  >
>;

export type CaptureState = {
  draft?: CaptureDraft;
  /** Bumps on every parse so the review form remounts with the new values. */
  run?: number;
  usedAi?: boolean;
  /** Which AI filled the draft, e.g. "Gemini (gemini-3.1-flash-lite)" or "Groq (openai/gpt-oss-120b)". */
  aiProvider?: string;
  /** Set when every AI failed. The draft still holds links and email from the paste. */
  aiError?: { title: string; message: string; retryable: boolean; retryAt?: number };
  error?: string;
  duplicates?: Array<{ id: string; name: string; business_name: string | null }>;
};

const MAX_INPUT = 60_000;

function field(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.slice(0, MAX_INPUT) : "";
}

/** Step 1 of Capture: paste in, draft out. Nothing is saved here. */
export async function parseCapture(prev: CaptureState, fd: FormData): Promise<CaptureState> {
  const db = await crmDb();
  const run = (prev.run ?? 0) + 1;
  const mode = fd.get("mode") === "manual" ? "manual" : "ai";

  const profileRaw = field(fd, "profile");
  const contactRaw = field(fd, "contact");
  const extraRaw = field(fd, "extra");
  if (!profileRaw.trim() && !contactRaw.trim()) {
    return { run, error: "Paste the profile text first (and the contact info if they have any)." };
  }

  const profile = cleanProfileText(profileRaw);
  const contact = cleanProfileText(contactRaw, 6000);
  const extra = cleanProfileText(extraRaw, 8000);
  const found = extractContacts(`${profile}\n${extra}`, contact);
  const allText = `${profile}\n${contact}\n${extra}`;

  const { data: industryRows } = await db
    .from("crm_options")
    .select("id, label")
    .eq("list", "industry")
    .eq("archived", false)
    .order("position");
  const industries = industryRows ?? [];

  const draft: CaptureDraft = {
    source: "linkedin",
    email: found.emails[0],
    linkedin: found.linkedin ?? undefined,
    instagram: found.instagram ?? undefined,
    website: found.websites[0],
  };
  if (!found.linkedin && found.instagram) draft.source = "instagram";

  let usedAi = false;
  let aiProvider: string | undefined;
  let aiError: CaptureState["aiError"];

  if (mode === "ai") {
    try {
      const result = await parseProspect({
        profile,
        contact,
        extra,
        industries: industries.map((i) => i.label),
      });
      const ai = result.prospect;
      usedAi = true;
      aiProvider = result.provider;
      draft.name = ai.name ?? undefined;
      draft.business_name = ai.business_name ?? undefined;
      // Exact values from plain code win. AI values are only used if they appear in the paste.
      if (!draft.email && ai.email && allText.toLowerCase().includes(ai.email.toLowerCase())) {
        draft.email = ai.email.toLowerCase();
      }
      if (!draft.website && ai.website && websiteInText(ai.website, allText)) draft.website = ai.website;
      if (!draft.instagram && ai.instagram && allText.toLowerCase().includes(ai.instagram.replace(/^@/, "").toLowerCase())) {
        draft.instagram = ai.instagram.startsWith("@") ? ai.instagram : `@${ai.instagram}`;
      }
      if (ai.country && COUNTRIES.some((c) => c.code === ai.country)) draft.country = ai.country;
      const industry = ai.industry && industries.find((i) => i.label.toLowerCase() === ai.industry!.toLowerCase());
      if (industry) draft.industry_id = industry.id;
      const summary = [ai.headline ? `Headline: ${ai.headline}` : null, ai.profile_summary].filter(Boolean).join("\n");
      draft.profile_summary = summary || undefined;
    } catch (e) {
      if (!(e instanceof AiError)) throw e;
      aiError = {
        title: e.title,
        message: e.message,
        retryable: e.retryable,
        retryAt: e.retryAfter ? Date.now() + e.retryAfter * 1000 : undefined,
      };
    }
  }

  if (!usedAi) {
    // Fill by hand: the first line of a profile paste is usually the name.
    const firstLine = profile.split("\n").find((l) => l.trim());
    if (firstLine && firstLine.length <= 80) draft.name = firstLine;
  }

  // Duplicates: same LinkedIn profile or same email.
  const duplicates: CaptureState["duplicates"] = [];
  const slug = linkedinSlug(draft.linkedin);
  if (slug) {
    const { data } = await db
      .from("leads")
      .select("id, name, business_name")
      .ilike("linkedin", `%linkedin.com/in/${slug.replace(/[%_\\]/g, "\\$&")}%`)
      .limit(5);
    duplicates.push(...(data ?? []));
  }
  if (draft.email) {
    const { data } = await db.from("leads").select("id, name, business_name").eq("email", draft.email).limit(5);
    for (const d of data ?? []) if (!duplicates.some((x) => x.id === d.id)) duplicates.push(d);
  }

  return { run, draft, usedAi, aiProvider, aiError, duplicates };
}
