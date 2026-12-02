import type { ActivityType, AuditStatus, DealStatus, LeadSource, OptionList } from "./types";

// Fixed lists. The auto rules depend on these values, so they live in code.
// Editable lists (industry, stage, quiet reason, offer, lost reason) live in crm_options.

export const LEAD_SOURCES: Record<LeadSource, string> = {
  website: "Website",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  referral: "Referral",
  other: "Other",
};

export const ACTIVITY_TYPES: Record<ActivityType, string> = {
  message_sent: "Message sent",
  reply_received: "Reply received",
  follow_up: "Follow-up",
  call: "Call",
  audit_sent: "Audit sent",
  proposal_sent: "Proposal sent",
  note: "Note",
};

export const AUDIT_STATUSES: Record<AuditStatus, string> = {
  not_offered: "Not offered",
  offered: "Offered",
  sent: "Sent",
};

export const DEAL_STATUSES: Record<DealStatus, string> = {
  open: "Open",
  won: "Won",
  lost: "Lost",
};

export const OPTION_LISTS: Record<OptionList, { label: string; description: string }> = {
  stage: {
    label: "Stages",
    description: "Fixed. Every new lead starts at New with a follow-up of today. Closed stages need no follow-up.",
  },
  quiet_reason: { label: "Quiet reasons", description: "Shown when a lead is in a stage that needs one." },
  industry: { label: "Industries", description: "What kind of business the lead runs." },
  offer: { label: "Offers", description: "What a deal is for." },
  lost_reason: { label: "Lost reasons", description: "Why a deal was lost." },
};

export const OPTION_LIST_ORDER: OptionList[] = ["stage", "quiet_reason", "industry", "offer", "lost_reason"];

export const CURRENCIES = ["USD", "GBP", "EUR", "AED", "CAD", "AUD", "PKR"] as const;

// ISO 3166-1 alpha-2. Names come from Intl.DisplayNames.
const COUNTRY_CODES = (
  "AE AF AL AM AO AR AT AU AZ BA BD BE BG BH BO BR BY CA CH CL CN CO CR CY CZ DE DK DO DZ EC EE EG ES ET " +
  "FI FR GB GE GH GR GT HK HR HU ID IE IL IN IQ IR IS IT JM JO JP KE KH KR KW KZ LB LK LT LU LV MA MD MK " +
  "MT MU MX MY NG NL NO NP NZ OM PA PE PH PK PL PR PT PY QA RO RS RU RW SA SE SG SI SK SN TH TN TR TT TW " +
  "TZ UA UG US UY UZ VE VN ZA ZM ZW"
).split(" ");

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

// Fixed names where Node's and the browser's ICU data disagree (that mismatch broke hydration of the
// country select, e.g. "Hong Kong SAR China" on the server vs "Hong Kong" in Chrome).
const NAME_OVERRIDES: Record<string, string> = { HK: "Hong Kong" };

const nameOf = (code: string) => NAME_OVERRIDES[code] ?? regionNames.of(code) ?? code;

export const COUNTRIES: Array<{ code: string; name: string }> = COUNTRY_CODES.map((code) => ({
  code,
  name: nameOf(code),
})).sort((a, b) => a.name.localeCompare(b.name));

export function countryName(code: string | null | undefined) {
  return code ? nameOf(code) : null;
}
