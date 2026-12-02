// Pulls links and emails out of pasted profile text with plain code. These values are
// exact, so they always win over the AI. Also used to reject AI values that are not in
// the paste (an email or website the model made up).

const SOCIAL_HOSTS = [
  "linkedin.com",
  "lnkd.in",
  "instagram.com",
  "facebook.com",
  "fb.com",
  "x.com",
  "twitter.com",
  "youtube.com",
  "youtu.be",
  "tiktok.com",
  "threads.net",
  "pinterest.com",
  "medium.com",
  "substack.com",
  "github.com",
  "wa.me",
  "whatsapp.com",
  "t.me",
  "calendly.com",
  "cal.com",
  "linktr.ee",
  "google.com",
  "goo.gl",
  "bit.ly",
];

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([A-Za-z0-9\-_%]+)/gi;
const INSTAGRAM_RE = /(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)/gi;
// A bare domain or URL. Used on the contact info paste, where LinkedIn lists websites without a scheme.
const DOMAIN_RE = /\b(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24})(\/[^\s)<>"']*)?/gi;
// In the profile body only links with a scheme or www count, to avoid matching "Inc." or "e.g.".
const LINK_RE = /\b(?:https?:\/\/|www\.)[^\s)<>"']+/gi;

const INSTAGRAM_RESERVED = new Set(["p", "reel", "reels", "stories", "explore", "accounts", "direct", "tv"]);

function hostOf(value: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function isSocial(host: string) {
  return SOCIAL_HOSTS.some((s) => host === s || host.endsWith(`.${s}`));
}

/** Canonical LinkedIn profile URL, or null. Accepts any linkedin.com/in/<slug> form. */
export function linkedinUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  LINKEDIN_RE.lastIndex = 0;
  const m = LINKEDIN_RE.exec(value);
  if (!m) return null;
  let slug = m[1];
  try {
    slug = decodeURIComponent(slug);
  } catch {
    /* keep as is */
  }
  return `https://www.linkedin.com/in/${slug.toLowerCase()}`;
}

/** The /in/<slug> part, used to find duplicates. */
export function linkedinSlug(value: string | null | undefined): string | null {
  const url = linkedinUrl(value);
  return url ? url.slice(url.lastIndexOf("/") + 1) : null;
}

/** Plain-code findings from the paste. */
export type Extracted = {
  emails: string[];
  linkedin: string | null;
  instagram: string | null;
  websites: string[];
};

export function extractContacts(profileText: string, contactText: string): Extracted {
  const all = `${contactText}\n${profileText}`;

  const emails = [...new Set((all.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()))].filter(
    (e) => !e.endsWith("@linkedin.com"),
  );

  const linkedin = linkedinUrl(contactText) ?? linkedinUrl(profileText);

  let instagram: string | null = null;
  INSTAGRAM_RE.lastIndex = 0;
  for (const m of all.matchAll(INSTAGRAM_RE)) {
    const handle = m[1].replace(/\.+$/, "");
    if (handle && !INSTAGRAM_RESERVED.has(handle.toLowerCase())) {
      instagram = `@${handle}`;
      break;
    }
  }

  const websites: string[] = [];
  const addSite = (raw: string) => {
    const cleaned = raw.replace(/[.,;:!?]+$/, "");
    const host = hostOf(cleaned);
    if (!host || isSocial(host) || !host.includes(".")) return;
    const url = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    if (!websites.some((w) => hostOf(w) === host)) websites.push(url);
  };

  // Contact info: bare domains are fine, but skip the ones that are part of an email.
  const contactNoEmails = contactText.replace(EMAIL_RE, " ");
  for (const m of contactNoEmails.matchAll(DOMAIN_RE)) addSite(m[0]);
  for (const m of profileText.matchAll(LINK_RE)) addSite(m[0]);

  return { emails, linkedin, instagram, websites };
}

/** True when the website's domain appears somewhere in the paste. Stops made-up websites. */
export function websiteInText(website: string, text: string): boolean {
  const host = hostOf(website);
  return !!host && text.toLowerCase().includes(host);
}
