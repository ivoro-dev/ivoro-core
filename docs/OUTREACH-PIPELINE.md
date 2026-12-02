# Outreach pipeline (Core + outreach chat)

Settled 30 Nov 2026. Core stores the data. The outreach chat (a Claude Project) writes the messages and decides
what happened. A free Gemini model only parses profiles. Plain code applies updates.

| Job | Who does it |
| --- | --- |
| Commenting, connecting, sending messages | Rana, by hand. Never automated. |
| Turning a profile paste into lead fields + profile summary | Gemini free tier (Core, `/crm/capture`) |
| Links and emails in the paste | Plain code (exact, wins over the AI) |
| Writing messages, reading replies, deciding stage and follow-up | Outreach chat (Claude Project) |
| Storing stage, dates, activity, summaries; Today view | Core |
| Reading the chat's update block | Plain code (`/crm/update`), no AI |

## The flow

1. **Warm up (manual).** Comment on their posts. They reply. Send a connection request. They accept.
2. **Capture (Core, **New lead** button, `/crm/capture`).** On their LinkedIn profile: Ctrl+A, Ctrl+C, paste into Profile. Open
   Contact info: Ctrl+A, Ctrl+C, paste into Contact info. Optional: a recent post. Click **Parse with AI**
   (or **Fill by hand**, which opens the plain form). A skeleton shows while Gemini reads, then the filled form
   replaces the paste box. Check the fields, save. Every new lead starts at **New** with a follow-up of today;
   Core warns if the LinkedIn URL or email already exists.
3. **Card to chat.** On the lead page click **Copy card**. Open a new chat for this prospect in the outreach
   Project and paste the card. The chat drafts the first message.
4. **Send (manual).** Rana edits and sends the message on LinkedIn.
5. **Update back.** Every chat reply ends with a `CORE-UPDATE` block. Paste it into **Apply update**
   (`/crm/update`, or the box on the lead page). Core logs the activities and sets stage, follow-up and summary.
6. **Replies.** Paste the prospect's reply into the same chat. The chat suggests the next message and a new
   update block. Repeat step 5.
7. **Follow-ups.** The Today view (`/crm`) lists who is due. Open the lead's chat, ask for the follow-up, send,
   apply the block.

If a chat is lost or stale, Copy card again: the card carries the latest stage, summaries and activity.

## Prospect card (Core → chat)

Plain text built by `src/features/crm/card.ts`. Example:

```
=== IVORO PROSPECT CARD ===
lead: 3f1c2a9e-1111-4222-8333-444455556666
Name: Sarah Mitchell
Business: Brightside Studio
Industry: Creative studio
Country: United Kingdom
LinkedIn: https://www.linkedin.com/in/sarah-mitchell-brand
Website: https://brightsidestudio.co.uk/
Email: sarah@brightsidestudio.co.uk
Source: LinkedIn

Stage: First message sent
Next follow-up: 2026-12-03
Follow-ups done: 0

Profile summary:
Headline: Founder at Brightside Studio | Brand strategy for coaches
Role: ...
Business: ...
Team: ...
Experience: ...
Recent posts: ...
Hooks: ...

Conversation summary:
(no conversation yet)

Recent activity (newest first):
(none)

Card made: 2026-11-30
Stages: New, First message sent, Conversing, Audit sent, Call booked, Proposal sent, Won, Lost, Gone quiet, Not interested, Parked
Quiet reasons: Left on seen, Never opened, Dropped mid-conversation
Activity types: message_sent, reply_received, follow_up, call, audit_sent, proposal_sent, note
=== END CARD ===
```

The `Stages` line comes from the stages in the database (fixed since 2 Dec 2026, not editable in Settings) and
`Quiet reasons` from the editable list in Settings, so the chat always sees the current labels.

## CORE-UPDATE block (chat → Core)

Parsed by `src/features/crm/core-update.ts`, applied by `src/features/crm/update-actions.ts`.

```
CORE-UPDATE
lead: 3f1c2a9e-1111-4222-8333-444455556666
stage: Conversing
next_follow_up: 2026-12-03
activity: message_sent | First message, asked about their client onboarding
activity: reply_received | Said onboarding is all email and a Google form
audit_status: offered
conversation_summary: Runs a 4 person branding studio. Onboarding is email + Google form, she called it messy. Open to a free audit.
END
```

Rules:

- `CORE-UPDATE` starts the block, `END` ends it. It may sit inside a ``` code block.
- One `key: value` per line. Keys: `lead` (required), `stage`, `quiet_reason`, `next_follow_up`, `activity`
  (repeat for several), `conversation_summary`, `audit_status`, `audit_link`, `email`, `website`, `instagram`.
  Unknown keys are rejected.
- `lead`: the id from the card's `lead:` line. A LinkedIn URL also works as a fallback.
- `stage` and `quiet_reason`: exact labels from the card (case doesn't matter). `quiet_reason` only with a
  stage that needs one (Gone quiet).
- `next_follow_up`: `YYYY-MM-DD`. Required whenever the lead is in an open stage and has no date yet. `none`
  for closed stages (Won, Lost, Not interested). Leave the line out to keep the current date.
- `activity`: `type | one-line note`. Types: `message_sent`, `reply_received`, `follow_up`, `call`, `audit_sent`,
  `proposal_sent`, `note`. Use `follow_up` only for a follow-up message after no reply; it drives the
  Follow-ups done count. First message is `message_sent`.
- `conversation_summary`: the full updated summary (it replaces the old one). Put it last. It can run over
  several lines, but no line inside it may start with a field name.
- `audit_status`: `not_offered`, `offered` or `sent`.
- Leave a line out to keep the current value.
- The chat writes the block assuming Rana sends the drafted message. If he doesn't send it, he doesn't paste
  the block.
- The box on a lead page only accepts blocks for that lead. `/crm/update` finds the lead itself.

Core checks everything before saving: unknown stage, missing follow-up date on an open stage, bad dates, bad
links. On an error nothing on the lead is changed and the pasted text stays in the box.

## Gemini parser

- Model: `GEMINI_MODEL` (default `gemini-3.1-flash-lite`), key: `GEMINI_API_KEY`, both in `.env.local`.
- Free tier, Google AI Studio. Limits are per Google Cloud project and shown in AI Studio. About 1,500 requests
  a day on Flash-Lite at the time of writing, far above one call per prospect.
- The free tier may use inputs to improve Google's products, so only public profile text is sent. Conversation
  text never goes to Gemini.
- Before sending, `capture/clean.ts` strips LinkedIn menu and button text and repeated lines (roughly halves the
  tokens). `capture/extract.ts` pulls emails and links with regex; AI emails and websites that don't appear in
  the paste are thrown away.
- If Gemini fails, the paste box stays and a toast at the top explains the error in plain words. **Retry** shows
  only when trying again can work (per-minute limit, with a countdown from Gemini's `retryDelay`; busy servers;
  timeout; no connection; empty or garbled answer). No Retry for: daily limit used up, bad or missing key, retired
  model, blocked or rejected paste. **Continue without AI** opens the form with links and email from the paste.
  **Fill by hand** skips the AI entirely and opens `/crm/leads/new`.
