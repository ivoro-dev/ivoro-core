// Central place to read environment variables. Add new ones here and in .env.example.
export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  mainSiteUrl: process.env.MAIN_SITE_URL ?? "https://ivoro.dev",
  // Where clients log in. Used in the welcome message.
  portalUrl: (process.env.PORTAL_URL ?? "https://portal.ivoro.dev").replace(/\/+$/, ""),
  // Business timezone: decides what "today" means for follow-ups.
  timezone: process.env.APP_TIMEZONE ?? "Asia/Karachi",
};

/**
 * AI settings for the prospect parser. Read at call time so a new key needs no rebuild.
 * GEMINI_MODELS is a comma list tried in order; GEMINI_MODEL (one id) still works and goes first.
 */
export function aiConfig() {
  const list = (process.env.GEMINI_MODELS || "gemini-3.1-flash-lite,gemini-3.5-flash-lite")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const single = process.env.GEMINI_MODEL?.trim();
  const geminiModels = single ? [single, ...list.filter((m) => m !== single)] : list;
  return {
    geminiKey: process.env.GEMINI_API_KEY ?? "",
    geminiModels,
    groqKey: process.env.GROQ_API_KEY ?? "",
    groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  };
}
