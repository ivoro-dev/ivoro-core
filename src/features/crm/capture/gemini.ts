import "server-only";
import { geminiConfig } from "@/lib/env";

// Calls Gemini (Google AI Studio REST API) to turn a cleaned profile paste into prospect
// fields. Only public profile text is sent here, never conversations: the free tier may
// use inputs to improve Google's products.

/**
 * A Gemini failure explained in plain words. `retryable` is true only when trying the same paste again can
 * work (busy servers, timeouts, a per-minute limit, a garbled answer). `retryAfter` is seconds to wait first.
 */
export class AiError extends Error {
  readonly title: string;
  readonly retryable: boolean;
  readonly retryAfter?: number;

  constructor(title: string, message: string, retryable: boolean, retryAfter?: number) {
    super(message);
    this.title = title;
    this.retryable = retryable;
    this.retryAfter = retryAfter;
  }
}

/** Seconds from Gemini's RetryInfo ("retryDelay": "37s"), if it sent one. */
function retryDelay(body: string): number | undefined {
  const m = body.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/);
  return m ? Math.min(Math.ceil(Number(m[1])), 300) : undefined;
}

function httpError(status: number, body: string, model: string): AiError {
  if (status === 429) {
    if (/PerDay/i.test(body)) {
      return new AiError(
        "Daily AI limit used up",
        "The free Gemini plan allows a set number of requests per day, and today's are used. It resets at midnight Pacific time (about 1 pm in Pakistan). Retrying now won't work.",
        false,
      );
    }
    const wait = retryDelay(body) ?? 60;
    return new AiError(
      "Too many requests at once",
      `The free Gemini plan only allows a few requests per minute. Wait about ${wait} seconds and it will work again.`,
      true,
      wait,
    );
  }
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(body))) {
    return new AiError(
      "Google rejected the AI key",
      "The Gemini key in GEMINI_API_KEY is wrong, expired or not allowed to use this model. Retrying won't help: fix the key in AI Studio and .env.local.",
      false,
    );
  }
  if (status === 404) {
    return new AiError(
      "AI model name is out of date",
      `Google no longer offers the model "${model}". Retrying won't help: set GEMINI_MODEL to a current Flash-Lite model id from AI Studio.`,
      false,
    );
  }
  if (status === 400) {
    return new AiError(
      "Gemini couldn't accept this paste",
      "Google said the request was not valid. Retrying the same paste won't help. Try a shorter paste, or continue without AI.",
      false,
    );
  }
  if (status >= 500) {
    return new AiError(
      "Gemini is busy right now",
      "Google's AI servers are overloaded or having a problem. This is usually temporary, so trying again in a few seconds should work.",
      true,
      5,
    );
  }
  return new AiError("Gemini returned an error", `Google answered with error ${status}. Trying again may work.`, true);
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

const SYSTEM = `You turn a pasted LinkedIn or Instagram profile into a prospect card for a B2B outreach CRM.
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

function schema(industries: string[]) {
  const s = (description: string) => ({ type: "STRING", nullable: true, description });
  return {
    type: "OBJECT",
    properties: {
      name: s("Full name"),
      business_name: s("Business they own or run"),
      headline: s("LinkedIn headline"),
      email: s("Email if present in the paste"),
      website: s("Website if present in the paste"),
      instagram: s("Instagram handle as @handle if present"),
      country: s("ISO 3166-1 alpha-2 country code"),
      industry: { type: "STRING", nullable: true, enum: industries, description: "One allowed industry label" },
      profile_summary: s("Labelled summary lines"),
    },
    required: ["name", "profile_summary"],
    propertyOrdering: [
      "name",
      "business_name",
      "headline",
      "email",
      "website",
      "instagram",
      "country",
      "industry",
      "profile_summary",
    ],
  };
}

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.toLowerCase() !== "null" && t.toLowerCase() !== "unknown" ? t : null;
}

export async function parseProspectWithGemini(input: {
  profile: string;
  contact: string;
  extra: string;
  industries: string[];
}): Promise<AiProspect> {
  const { apiKey, model } = geminiConfig();
  if (!apiKey) {
    throw new AiError(
      "AI parsing isn't set up",
      "There is no Gemini key. Add GEMINI_API_KEY to .env.local and restart the app. Retrying won't help until then.",
      false,
    );
  }

  const prompt = [
    `Allowed industry labels: ${input.industries.join(", ")}`,
    "",
    "=== PROFILE ===",
    input.profile || "(empty)",
    "",
    "=== CONTACT INFO ===",
    input.contact || "(empty)",
    ...(input.extra ? ["", "=== EXTRA (recent post or notes) ===", input.extra] : []),
  ].join("\n");

  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: schema(input.industries),
          },
        }),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      },
    );
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    throw timedOut
      ? new AiError(
          "Gemini took too long",
          "Google's AI didn't answer within 45 seconds. This is usually a slow moment on their side, so trying again should work.",
          true,
        )
      : new AiError(
          "Couldn't reach Gemini",
          "The app couldn't connect to Google's AI. Check the internet connection, then try again.",
          true,
        );
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw httpError(res.status, body, model);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
    promptFeedback?: { blockReason?: string };
  };
  if (data.promptFeedback?.blockReason) {
    throw new AiError(
      "Gemini refused this paste",
      "Google's safety filter blocked the text. The same paste will be blocked again, so continue without AI and fill the rest by hand.",
      false,
    );
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  if (!text) {
    throw new AiError(
      "Gemini sent back an empty answer",
      "The AI replied but with nothing in it. This happens now and then, so trying again usually works.",
      true,
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AiError(
      "Gemini's answer was garbled",
      "The AI's reply was cut off or in the wrong format, so the app couldn't read it. Trying again usually works.",
      true,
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
