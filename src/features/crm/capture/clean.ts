// Cleans a Ctrl+A paste of a LinkedIn (or Instagram) profile before it goes to the AI.
// LinkedIn pages carry a lot of menu and button text and repeat many lines for screen
// readers. Removing that roughly halves the tokens. Pure functions, no AI.

const NOISE_LINES = new Set(
  [
    "skip to main content",
    "home",
    "my network",
    "jobs",
    "messaging",
    "notifications",
    "me",
    "for business",
    "message",
    "more",
    "follow",
    "following",
    "connect",
    "pending",
    "like",
    "comment",
    "repost",
    "send",
    "save",
    "share",
    "report",
    "…see more",
    "...see more",
    "see more",
    "see less",
    "show all",
    "show more",
    "show less",
    "edit",
    "view",
    "visit",
    "visit website",
    "contact info",
    "mutual connections",
    "status is online",
    "status is reachable",
    "status is offline",
    "verified",
    "premium",
    "open to",
    "add profile section",
    "enhance profile",
    "resources",
    "close",
    "dismiss",
    "loaded",
    "·",
    "•",
    "1st",
    "2nd",
    "3rd",
    "3rd+",
    "· 1st",
    "· 2nd",
    "· 3rd",
    "· 3rd+",
  ].map((s) => s.toLowerCase()),
);

const NOISE_PATTERNS: RegExp[] = [
  /^\d{1,3}$/, // badge counts
  /^\d+ notifications? total$/i,
  /^\d+ new notifications?$/i,
  /^try premium/i,
  /^reactivate premium/i,
  /^retry premium/i,
  /^show all \d+/i,
  /^show all .+$/i,
  /^\d+\s*(reactions?|comments?|reposts?|likes?)$/i,
  /^(like|comment|repost|send)\s*$/i,
  /^view .*(graphic link|profile)$/i,
  /^more actions?$/i,
  /^activate to view larger image/i,
  /^(image|video|document) (of|for) /i,
  /^\d+\s*(followers?|connections?)$/i, // kept below as a fact, see keepFact()
];

// Sections that come after the profile itself. Everything from here on is dropped.
const CUT_MARKERS = [/^linkedin corporation ©/i, /^about\s+accessibility\s+/i, /^select language$/i];

/** Facts that match a noise pattern but are worth keeping. */
function keepFact(line: string) {
  return /^\d[\d,.]*\+?\s*(followers?|connections?)$/i.test(line);
}

export function cleanProfileText(raw: string, maxChars = 24000): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];

  for (const original of lines) {
    const line = original.replace(/\s+/g, " ").trim();
    if (CUT_MARKERS.some((re) => re.test(line))) break;
    if (!line) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    if (NOISE_LINES.has(line.toLowerCase())) continue;
    if (!keepFact(line) && NOISE_PATTERNS.some((re) => re.test(line))) continue;
    // LinkedIn repeats many lines twice in a row (visible text + screen reader text).
    const prev = out.length && out[out.length - 1] === "" ? out[out.length - 2] : out[out.length - 1];
    if (prev && prev.toLowerCase() === line.toLowerCase()) continue;
    out.push(line);
  }

  let text = out.join("\n").trim();
  if (text.length > maxChars) text = `${text.slice(0, maxChars)}\n[cut: paste was too long]`;
  return text;
}
