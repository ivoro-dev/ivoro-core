// Parser for the CORE-UPDATE block that the outreach chat writes at the end of a reply.
// Plain code, no AI: the format is fixed, so it is read exactly or rejected with a clear
// error. Format spec: docs/OUTREACH-PIPELINE.md. Pure functions, safe to unit test.

import { ACTIVITY_TYPES, AUDIT_STATUSES } from "./constants";
import type { ActivityType, AuditStatus } from "./types";

export type ParsedUpdate = {
  lead: string;
  stage?: string;
  quietReason?: string;
  /** YYYY-MM-DD, or null when the block says "none". */
  nextFollowUp?: string | null;
  activities: Array<{ type: ActivityType; note: string | null }>;
  conversationSummary?: string;
  auditStatus?: AuditStatus;
  auditLink?: string;
  email?: string;
  website?: string;
  instagram?: string;
};

export class UpdateParseError extends Error {}

const KEYS = [
  "lead",
  "stage",
  "quiet_reason",
  "next_follow_up",
  "activity",
  "conversation_summary",
  "audit_status",
  "audit_link",
  "email",
  "website",
  "instagram",
] as const;
type Key = (typeof KEYS)[number];

const KEY_ALIASES: Record<string, Key> = {
  lead_id: "lead",
  follow_up: "next_follow_up",
  next_followup: "next_follow_up",
  next_follow_up_date: "next_follow_up",
  summary: "conversation_summary",
  conversation: "conversation_summary",
  quiet: "quiet_reason",
  audit: "audit_status",
};

const EMPTY = new Set(["", "-", "none", "null", "n/a", "na", "keep", "same", "unchanged", "no change"]);

function normKey(raw: string): Key | null {
  const k = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if ((KEYS as readonly string[]).includes(k)) return k as Key;
  return KEY_ALIASES[k] ?? null;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s-]+/g, "_");

function activityType(raw: string): ActivityType {
  const n = norm(raw);
  for (const [value, label] of Object.entries(ACTIVITY_TYPES)) {
    if (n === value || n === norm(label)) return value as ActivityType;
  }
  const aliases: Record<string, ActivityType> = {
    message: "message_sent",
    first_message: "message_sent",
    sent: "message_sent",
    reply: "reply_received",
    replied: "reply_received",
    followup: "follow_up",
    audit: "audit_sent",
    proposal: "proposal_sent",
  };
  if (aliases[n]) return aliases[n];
  throw new UpdateParseError(
    `Unknown activity type "${raw.trim()}". Use one of: ${Object.keys(ACTIVITY_TYPES).join(", ")}.`,
  );
}

function auditStatus(raw: string): AuditStatus {
  const n = norm(raw);
  for (const [value, label] of Object.entries(AUDIT_STATUSES)) {
    if (n === value || n === norm(label)) return value as AuditStatus;
  }
  throw new UpdateParseError(`Unknown audit status "${raw.trim()}". Use not_offered, offered or sent.`);
}

/** Finds the block in a pasted reply. Accepts it inside ``` fences, with **bold** keys, or with "- " bullets. */
export function parseCoreUpdate(input: string): ParsedUpdate {
  const lines = input.replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((l) => /^\W*core[\s_-]?update\W*$/i.test(l.trim()));
  if (start === -1) throw new UpdateParseError('No "CORE-UPDATE" line found. Paste the whole block from the chat.');

  const fields: Partial<Record<Key, string>> = {};
  const activities: string[] = [];
  let current: Key | null = null;
  const unknown: string[] = [];

  for (const rawLine of lines.slice(start + 1)) {
    const line = rawLine.replace(/^\s*(?:[-*]\s+)?/, "").replace(/\*\*/g, "");
    const trimmed = line.trim();
    if (/^(```|end|end[\s_-]?update|end[\s_-]?core[\s_-]?update)$/i.test(trimmed)) {
      if (trimmed.startsWith("```") && !Object.keys(fields).length && !activities.length) continue; // opening fence
      break;
    }
    const m = /^([A-Za-z][A-Za-z _-]{1,30}):\s?(.*)$/.exec(trimmed);
    const key = m ? normKey(m[1]) : null;
    if (m && key) {
      current = key;
      const value = m[2].trim();
      if (key === "activity") activities.push(value);
      else if (fields[key] !== undefined && key !== "conversation_summary") {
        throw new UpdateParseError(`"${key}" appears twice. Keep one.`);
      } else fields[key] = value;
      continue;
    }
    if (m && !key && current !== "conversation_summary") {
      unknown.push(m[1]);
      continue;
    }
    // Continuation line: only the conversation summary can span several lines.
    if (current === "conversation_summary") {
      fields.conversation_summary = `${fields.conversation_summary ?? ""}\n${line.trimEnd()}`;
    } else if (trimmed) {
      throw new UpdateParseError(`Can't read this line: "${trimmed.slice(0, 80)}". Each line needs "key: value".`);
    }
  }

  if (unknown.length) {
    throw new UpdateParseError(`Unknown field(s): ${unknown.join(", ")}. Allowed: ${KEYS.join(", ")}.`);
  }

  const lead = fields.lead?.trim();
  if (!lead) throw new UpdateParseError('The block needs a "lead:" line (the id from the prospect card).');

  const value = (k: Key) => {
    const v = fields[k]?.trim();
    return v === undefined || EMPTY.has(v.toLowerCase()) ? undefined : v;
  };

  const out: ParsedUpdate = { lead, activities: [] };

  const stage = value("stage");
  if (stage) out.stage = stage;
  const quiet = value("quiet_reason");
  if (quiet) out.quietReason = quiet;

  const follow = fields.next_follow_up?.trim();
  if (follow !== undefined && follow !== "") {
    if (/^(none|null|-|n\/a|closed)$/i.test(follow)) out.nextFollowUp = null;
    else if (!/^(keep|same|unchanged)$/i.test(follow)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(follow) || Number.isNaN(Date.parse(follow))) {
        throw new UpdateParseError(`next_follow_up "${follow}" must be a date like 2026-12-03, or "none".`);
      }
      out.nextFollowUp = follow;
    }
  }

  for (const raw of activities) {
    if (!raw || EMPTY.has(raw.toLowerCase())) continue;
    const [typePart, ...noteParts] = raw.split("|");
    const note = noteParts.join("|").trim();
    out.activities.push({ type: activityType(typePart), note: note ? note.slice(0, 1000) : null });
  }

  const summary = fields.conversation_summary?.trim();
  if (summary && !EMPTY.has(summary.toLowerCase())) out.conversationSummary = summary.slice(0, 10000);

  const audit = value("audit_status");
  if (audit) out.auditStatus = auditStatus(audit);
  const auditLink = value("audit_link");
  if (auditLink) out.auditLink = auditLink;
  const email = value("email");
  if (email) out.email = email;
  const website = value("website");
  if (website) out.website = website;
  const instagram = value("instagram");
  if (instagram) out.instagram = instagram;

  const changes =
    out.stage || out.quietReason || out.nextFollowUp !== undefined || out.activities.length || out.conversationSummary ||
    out.auditStatus || out.auditLink || out.email || out.website || out.instagram;
  if (!changes) throw new UpdateParseError("The block has a lead but nothing to change.");

  return out;
}
