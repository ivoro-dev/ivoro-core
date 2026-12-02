// Central place to read environment variables. Add new ones here and in .env.example.
export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  mainSiteUrl: process.env.MAIN_SITE_URL ?? "https://ivoro.dev",
  // Business timezone: decides what "today" means for follow-ups.
  timezone: process.env.APP_TIMEZONE ?? "Asia/Karachi",
};

/** Gemini (Google AI Studio) settings for the prospect parser. Read at call time so a new key needs no rebuild. */
export function geminiConfig() {
  return {
    apiKey: process.env.GEMINI_API_KEY ?? "",
    model: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
  };
}
