import "server-only";
import { aiConfig } from "@/lib/env";
import { AiError } from "./ai-shared";
import type { AiProspect, ProspectInput } from "./ai-shared";
import { callGemini } from "./gemini";
import { callGroq } from "./groq";

// The fallback chain for parsing a profile paste:
//   1. each Gemini model in GEMINI_MODELS, in order (default: 3.1 Flash-Lite, then 3.5 Flash-Lite)
//      - "busy" (503) is retried on the same model twice, after 2 s and 6 s
//      - any other failure moves straight on to the next model
//   2. Groq (GROQ_MODEL, default gpt-oss-120b), if GROQ_API_KEY is set
//   3. if all fail, one AiError that lists what happened at each step; the UI offers Continue without AI.
// Gemini models each have their own free quota and often their own capacity, so a second model is a real fallback.
// Groq is a different company, so it still works when Google is down or the Gemini key is broken.

export { AiError } from "./ai-shared";
export type { AiProspect } from "./ai-shared";

const BUSY_RETRY_DELAYS_MS = [2000, 6000];
/** Past this, stop retrying busy Gemini models and go to Groq, so a parse never hangs for minutes. */
const GEMINI_BUDGET_MS = 60_000;

/** Models whose daily quota is used, until this epoch ms. In memory: a server restart forgets it (harmless). */
const exhaustedUntil = new Map<string, number>();

/** Epoch ms of the next midnight in Los Angeles, when Gemini daily quotas reset. */
function nextPacificMidnight(now = Date.now()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const sinceMidnight = (get("hour") * 3600 + get("minute") * 60 + get("second")) * 1000;
  return now - sinceMidnight + 24 * 3600 * 1000;
}

type Step = { label: string; key: string; run: () => Promise<AiProspect>; resetAt: () => number };

export type AiResult = { prospect: AiProspect; provider: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function parseProspect(input: ProspectInput): Promise<AiResult> {
  const cfg = aiConfig();
  const steps: Step[] = [];
  if (cfg.geminiKey) {
    for (const model of cfg.geminiModels) {
      steps.push({
        label: `Gemini (${model})`,
        key: `gemini:${model}`,
        run: () => callGemini(cfg.geminiKey, model, input),
        resetAt: () => nextPacificMidnight(),
      });
    }
  }
  if (cfg.groqKey) {
    steps.push({
      label: `Groq (${cfg.groqModel})`,
      key: `groq:${cfg.groqModel}`,
      run: () => callGroq(cfg.groqKey, cfg.groqModel, input),
      resetAt: () => Date.now() + 24 * 3600 * 1000,
    });
  }

  if (steps.length === 0) {
    throw new AiError(
      "AI parsing isn't set up",
      "There is no AI key. Add GEMINI_API_KEY (and GROQ_API_KEY as a backup) to .env.local and restart the app.",
      false,
      undefined,
      "key",
    );
  }

  const started = Date.now();
  const failures: Array<{ label: string; error: AiError }> = [];
  const deadProviders = new Set<string>();

  for (const step of steps) {
    const provider = step.key.split(":")[0];
    if (deadProviders.has(provider)) continue;
    const until = exhaustedUntil.get(step.key);
    if (until && until > Date.now()) {
      failures.push({
        label: step.label,
        error: new AiError("Daily limit used up", "daily limit already used today", false, undefined, "daily"),
      });
      continue;
    }

    const isGemini = provider === "gemini";
    for (let attempt = 0; ; attempt++) {
      try {
        const prospect = await step.run();
        return { prospect, provider: step.label };
      } catch (e) {
        if (!(e instanceof AiError)) throw e;
        const canRetry =
          e.kind === "busy" &&
          attempt < BUSY_RETRY_DELAYS_MS.length &&
          !(isGemini && Date.now() - started > GEMINI_BUDGET_MS);
        if (canRetry) {
          await sleep(BUSY_RETRY_DELAYS_MS[attempt]);
          continue;
        }
        if (e.kind === "daily") exhaustedUntil.set(step.key, step.resetAt());
        if (e.kind === "key") deadProviders.add(provider);
        failures.push({ label: step.label, error: e });
        break;
      }
    }
  }

  throw combine(failures);
}

/** One error for the toast when every step failed. A single failure keeps its own wording. */
function combine(failures: Array<{ label: string; error: AiError }>): AiError {
  if (failures.length === 1) return failures[0].error;
  const retryable = failures.some((f) => f.error.retryable);
  const waits = failures.map((f) => f.error.retryAfter).filter((w): w is number => !!w);
  const lines = failures.map((f) => `${f.label}: ${f.error.title}.`).join(" ");
  const keyProblem = failures.find((f) => f.error.kind === "key");
  return new AiError(
    "No AI could read this right now",
    `Tried every AI in order. ${lines}${keyProblem ? ` ${keyProblem.error.message}` : ""} ${
      retryable ? "Trying again later may work, or continue without AI." : "Continue without AI for now."
    }`,
    retryable,
    retryable && waits.length ? Math.min(...waits) : undefined,
    failures[failures.length - 1].error.kind,
  );
}
