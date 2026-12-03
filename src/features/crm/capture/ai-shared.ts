// Shared by every AI provider that parses a profile paste: the error type, the result shape, the prompt and the
// cleanup of the model's JSON. Only public profile text is ever sent: the free tiers may use inputs.

/**
 * An AI failure explained in plain words. `retryable` is true only when trying the same paste again can work
 * (busy servers, timeouts, a per-minute limit, a garbled answer). `retryAfter` is seconds to wait first.
 * `kind` tells the fallback chain what to do next (see `ai.ts`).
 */
export type AiErrorKind =
  | "busy" // 5xx: overloaded, worth a short retry on the same model
  | "minute" // per-minute limit: this model waits, the next one can still work
  | "daily" // daily limit used: skip this model until its quota resets
  | "key" // missing or rejected key: skip every model of this provider
  | "model" // model id retired: skip this model
  | "input" // provider refused this paste (400, too large, safety block)
  | "answer" // empty or garbled answer
  | "network"; // timeout or no connection

export class AiError extends Error {
  readonly title: string;
  readonly retryable: boolean;
  readonly retryAfter?: number;
  readonly kind: AiErrorKind;

  constructor(title: string, message: string, retryable: boolean, retryAfter?: number, kind: AiErrorKind = "answer") {
    super(message);
    this.title = title;
    this.retryable = retryable;
    this.retryAfter = retryAfter;
    this.kind = kind;
  }
}

export type AiProspect = {
  name: string | null;
  business_name: string | null;
  headline: string | null;
  email: string | null;
  website: string | null;
  instagram: string | null;
  country: string | null;
  industry: string | null;
  profile_summary: string | null;
};

export type ProspectInput = {
  profile: string;
  contact: string;
  extra: string;
  industries: string[];
};

export const FIELDS = [
  "name",
  "business_name",
  "headline",
  "email",
  "website",
  "instagram",
  "country",
  "industry",
  "profile_summary",
] as const;

export const FIELD_DESCRIPTIONS: Record<(typeof FIELDS)[number], string> = {
  name: "Full name",
  business_name: "Business they own or run",
  headline: "LinkedIn headline",
  email: "Email if present in the paste",
  website: "Website if present in the paste",
  instagram: "Instagram handle as @handle if present",
  country: "ISO 3166-1 alpha-2 country code",
  industry: "One allowed industry label",
  profile_summary: "Labelled summary lines",
};

export const SYSTEM = `You turn a pasted LinkedIn or Instagram profile into a prospect card for a B2B outreach CRM.
The paste is messy: menu text, buttons and repeated lines. Ignore all of that.

Rules:
- Use only facts that are in the paste. Never guess or invent. If a field is not in the paste, return null.
- name: the person's full name, as written on the profile.
- business_name: the business they own or run now (current role). Null if they work for someone else's company and own nothing, or if unclear.
- headline: their LinkedIn headline, as written.
- email, website, instagram: only if they appear in the paste. instagram as "@handle".
- country: ISO 3166-1 alpha-2 code (for example US, GB, CA, AU, IE, DE) from their location line. Null if no location.
- industry: pick exactly one label from the allowed list that best fits what they do. Null if none fits.
- profile_summary: plain text for a salesperson writing them a personal message. Use these labelled lines, each short:
  Role: what they do and their current title.
  Business: what they sell, to whom, and any packages or prices they state.
  Team: team size signals (team members, hiring, solo). "unknown" if none.
  Experience: years in business or notable past roles.
  Recent posts: what they post about. Quote one short line (under 15 words) if a post is in the paste.
  Hooks: 2 to 3 specific, non-generic things worth mentioning in a first message.
  Keep it under 1,200 characters. No marketing words, no em dashes.`;

export function buildPrompt(input: ProspectInput): string {
  return [
    `Allowed industry labels: ${input.industries.join(", ")}`,
    "",
    "=== PROFILE ===",
    input.profile || "(empty)",
    "",
    "=== CONTACT INFO ===",
    input.contact || "(empty)",
    ...(input.extra ? ["", "=== EXTRA (recent post or notes) ===", input.extra] : []),
  ].join("\n");
}

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.toLowerCase() !== "null" && t.toLowerCase() !== "unknown" ? t : null;
}

/** The model's text answer to a prospect, or an AiError if it isn't usable JSON. */
export function toProspect(text: string | undefined | null): AiProspect {
  if (!text || !text.trim()) {
    throw new AiError(
      "The AI sent back an empty answer",
      "The AI replied but with nothing in it. This happens now and then, so trying again usually works.",
      true,
      undefined,
      "answer",
    );
  }
  let parsed: Record<string, unknown>;
  try {
    // Some models wrap JSON in a code fence even in JSON mode.
    parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    throw new AiError(
      "The AI's answer was garbled",
      "The AI's reply was cut off or in the wrong format, so the app couldn't read it. Trying again usually works.",
      true,
      undefined,
      "answer",
    );
  }
  return {
    name: str(parsed.name),
    business_name: str(parsed.business_name),
    headline: str(parsed.headline),
    email: str(parsed.email),
    website: str(parsed.website),
    instagram: str(parsed.instagram),
    country: str(parsed.country)?.toUpperCase() ?? null,
    industry: str(parsed.industry),
    profile_summary: str(parsed.profile_summary),
  };
}

/** Wraps fetch failures (timeout, no connection) in an AiError. */
export function networkError(e: unknown, provider: string, seconds: number): AiError {
  const timedOut = e instanceof Error && e.name === "TimeoutError";
  return timedOut
    ? new AiError(
        `${provider} took too long`,
        `${provider} didn't answer within ${seconds} seconds. This is usually a slow moment on their side, so trying again should work.`,
        true,
        undefined,
        "network",
      )
    : new AiError(
        `Couldn't reach ${provider}`,
        `The app couldn't connect to ${provider}. Check the internet connection, then try again.`,
        true,
        undefined,
        "network",
      );
}
