import "server-only";
import { AiError, FIELD_DESCRIPTIONS, FIELDS, SYSTEM, buildPrompt, networkError, toProspect } from "./ai-shared";
import type { AiProspect, ProspectInput } from "./ai-shared";

// One call to one Gemini model (Google AI Studio REST API). The fallback order lives in `ai.ts`.

const TIMEOUT_S = 30;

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
        `The free Gemini plan allows a set number of requests per day on ${model}, and today's are used. It resets at midnight Pacific time (about 1 pm in Pakistan).`,
        false,
        undefined,
        "daily",
      );
    }
    const wait = retryDelay(body) ?? 60;
    return new AiError(
      "Too many requests at once",
      `The free Gemini plan only allows a few requests per minute. Wait about ${wait} seconds and it will work again.`,
      true,
      wait,
      "minute",
    );
  }
  if (status === 401 || status === 403 || (status === 400 && /api key/i.test(body))) {
    return new AiError(
      "Google rejected the AI key",
      "The Gemini key in GEMINI_API_KEY is wrong, expired or not allowed to use this model. Fix the key in AI Studio and .env.local.",
      false,
      undefined,
      "key",
    );
  }
  if (status === 404) {
    return new AiError(
      "AI model name is out of date",
      `Google no longer offers the model "${model}". Set GEMINI_MODELS to current Flash-Lite model ids from AI Studio.`,
      false,
      undefined,
      "model",
    );
  }
  if (status === 400) {
    return new AiError(
      "Gemini couldn't accept this paste",
      "Google said the request was not valid. Try a shorter paste, or continue without AI.",
      false,
      undefined,
      "input",
    );
  }
  if (status >= 500) {
    return new AiError(
      "Gemini is busy right now",
      "Google's AI servers are overloaded or having a problem. This is usually temporary, so trying again in a few seconds should work.",
      true,
      5,
      "busy",
    );
  }
  return new AiError("Gemini returned an error", `Google answered with error ${status}. Trying again may work.`, true);
}

function schema(industries: string[]) {
  const properties: Record<string, unknown> = {};
  for (const f of FIELDS) {
    properties[f] =
      f === "industry"
        ? { type: "STRING", nullable: true, enum: industries, description: FIELD_DESCRIPTIONS[f] }
        : { type: "STRING", nullable: true, description: FIELD_DESCRIPTIONS[f] };
  }
  return { type: "OBJECT", properties, required: ["name", "profile_summary"], propertyOrdering: [...FIELDS] };
}

export async function callGemini(apiKey: string, model: string, input: ProspectInput): Promise<AiProspect> {
  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: buildPrompt(input) }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
            responseSchema: schema(input.industries),
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_S * 1000),
        cache: "no-store",
      },
    );
  } catch (e) {
    throw networkError(e, "Gemini", TIMEOUT_S);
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
      "Google's safety filter blocked the text, so continue without AI and fill the rest by hand.",
      false,
      undefined,
      "input",
    );
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  return toProspect(text);
}
