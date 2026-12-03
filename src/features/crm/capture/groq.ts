import "server-only";
import { AiError, FIELD_DESCRIPTIONS, FIELDS, SYSTEM, buildPrompt, networkError, toProspect } from "./ai-shared";
import type { AiProspect, ProspectInput } from "./ai-shared";

// One call to Groq (OpenAI-compatible chat API). Used only when every Gemini model failed (see `ai.ts`).
// Free plan on gpt-oss-120b: about 30 requests/min, 1,000/day, but only 8,000 tokens/min, so roughly one or
// two profile parses a minute. Fine for a backup, not for the main provider.

const TIMEOUT_S = 30;
const URL = "https://api.groq.com/openai/v1/chat/completions";

function schema(industries: string[]) {
  const properties: Record<string, unknown> = {};
  for (const f of FIELDS) {
    properties[f] =
      f === "industry"
        ? { type: ["string", "null"], enum: [...industries, null], description: FIELD_DESCRIPTIONS[f] }
        : { type: ["string", "null"], description: FIELD_DESCRIPTIONS[f] };
  }
  // Strict mode needs every field listed as required (null is how "missing" is said) and no extra keys.
  return { type: "object", properties, required: [...FIELDS], additionalProperties: false };
}

function httpError(status: number, body: string, retryAfterHeader: string | null): AiError {
  const header = Number(retryAfterHeader);
  if (status === 429) {
    if (/per day|\(RPD\)|\(TPD\)/i.test(body)) {
      return new AiError(
        "Daily backup AI limit used up",
        "The free Groq plan's daily allowance is used. It resets within 24 hours.",
        false,
        undefined,
        "daily",
      );
    }
    const wait = Number.isFinite(header) && header > 0 ? Math.min(Math.ceil(header), 300) : 60;
    return new AiError(
      "Too many requests at once",
      `The free Groq plan only allows a little text per minute. Wait about ${wait} seconds and it will work again.`,
      true,
      wait,
      "minute",
    );
  }
  if (status === 413) {
    return new AiError(
      "Paste too long for the backup AI",
      "Groq's free plan can't take this much text in one go. Try a shorter paste (drop the Extra box), or continue without AI.",
      false,
      undefined,
      "input",
    );
  }
  if (status === 401 || status === 403) {
    return new AiError(
      "Groq rejected the AI key",
      "The key in GROQ_API_KEY is wrong or revoked. Make a new one at console.groq.com and put it in .env.local.",
      false,
      undefined,
      "key",
    );
  }
  if (status === 404) {
    return new AiError(
      "Backup AI model name is out of date",
      "Groq no longer offers the model in GROQ_MODEL. Pick a current one at console.groq.com/docs/models.",
      false,
      undefined,
      "model",
    );
  }
  if (status === 400 || status === 422) {
    return new AiError(
      "Groq couldn't accept this paste",
      "Groq said the request was not valid. Try a shorter paste, or continue without AI.",
      false,
      undefined,
      "input",
    );
  }
  if (status >= 498) {
    return new AiError(
      "Groq is busy right now",
      "Groq's servers are overloaded or having a problem. This is usually temporary.",
      true,
      5,
      "busy",
    );
  }
  return new AiError("Groq returned an error", `Groq answered with error ${status}. Trying again may work.`, true);
}

async function post(apiKey: string, body: unknown): Promise<Response> {
  try {
    return await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_S * 1000),
      cache: "no-store",
    });
  } catch (e) {
    throw networkError(e, "Groq", TIMEOUT_S);
  }
}

export async function callGroq(apiKey: string, model: string, input: ProspectInput): Promise<AiProspect> {
  const base = {
    model,
    temperature: 0.2,
    max_completion_tokens: 2000,
    // gpt-oss models think before answering; keep that short so it fits the per-minute token cap.
    ...(model.includes("gpt-oss") ? { reasoning_effort: "low" } : {}),
  };
  const messages = [
    { role: "system", content: SYSTEM },
    { role: "user", content: buildPrompt(input) },
  ];

  let res = await post(apiKey, {
    ...base,
    messages,
    response_format: {
      type: "json_schema",
      json_schema: { name: "prospect", strict: true, schema: schema(input.industries) },
    },
  });

  // Not every Groq model supports strict schemas. If this one doesn't, ask for plain JSON with the keys spelled out.
  if (res.status === 400) {
    const body = await res.text().catch(() => "");
    if (!/json_schema|response_format|structured/i.test(body)) throw httpError(400, body, null);
    res = await post(apiKey, {
      ...base,
      messages: [
        {
          role: "system",
          content: `${SYSTEM}\n\nAnswer with one JSON object with exactly these keys (string or null): ${FIELDS.join(", ")}.`,
        },
        messages[1],
      ],
      response_format: { type: "json_object" },
    });
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw httpError(res.status, body, res.headers.get("retry-after"));
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string | null } }> };
  return toProspect(data.choices?.[0]?.message?.content);
}
