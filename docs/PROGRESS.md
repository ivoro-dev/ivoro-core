# Ivoro Core: progress log

Read this first. Update it at the end of any session that changes the project (add a dated entry under
"Log" and adjust "Current state" / "Next up").

## What this is

Internal app behind ivoro.dev, hosted at core.ivoro.dev. One admin logs in and runs:

- **CRM**: tracks every lead from first contact to paid client. **Built.**
- **Outreach pipeline**: Capture (paste a profile, AI fills the lead: Gemini, Groq as backup), Copy card (for the outreach chat),
  Apply update (reads the chat's CORE-UPDATE block). **Built 30 Nov 2026, live-tested by 2 Dec 2026.**
  Spec: `docs/OUTREACH-PIPELINE.md`.
- **Content**: blog posts and reels that ivoro.dev pulls. **Not started** (types and tables only).

Business context (who Ivoro is, who it sells to, the rules): `docs/IVORO.md`.

## Current state (3 Dec 2026)

| Area | Status |
| --- | --- |
| Next.js app, auth, layout, theme | Done |
| Supabase connection + schema | Done, both migrations applied to the live project |
| CRM (spec v1) | Done and tested end to end |
| Website lead endpoint `POST /api/public/leads` | Done and tested; ivoro.dev form not yet wired to it |
| Capture `/crm/capture` (AI parser + regex) | Done, live-tested with a real Gemini key. The only way in (**New lead** button). AI fallback chain (3 Dec) mock-tested only: Groq not yet run with a real key |
| Copy card + Apply update `/crm/update` | Done, live-tested against Supabase |
| Stages | Fixed (not editable in Settings). Every new lead starts at New, follow-up today |
| Overview page `/` | Placeholder |
| Content (blog, reels, `GET /api/public/content`) | Placeholder |
| Git | Not a git repo yet |

## Stack and conventions

- Next.js 16.4 (App Router, `cacheComponents` + `partialPrefetching` on), React 19.3, TypeScript, Tailwind v4.
  This Next version differs from older ones: read `node_modules/next/dist/docs/` before using an API.
  Middleware is `src/proxy.ts`. Mutations call `refresh()` from `next/cache`. Data reads sit inside `<Suspense>`.
- Feature logic lives in `src/features/<name>`; pages in `src/app` stay thin.
- Auth: single admin from `ADMIN_USERNAME` / `ADMIN_PASSWORD`, HMAC-signed cookie (`src/lib/auth`).
  Checked in `proxy.ts`, the dashboard layout, and again in every CRM query/action via `crmDb()`.
- Supabase is the database only (no Supabase Auth). `getSupabase()` in `src/lib/supabase` is server-only
  and uses the secret key. RLS is on with no policies and anon/authenticated are revoked, so the
  publishable key can read nothing.
- DB types are hand-written in `src/lib/supabase/database.types.ts`. Keep them in sync with migrations
  (or run `npm run db:types` once `SUPABASE_PROJECT_ID` is set and the CLI is logged in).
- Dates: "today" uses `APP_TIMEZONE` (default `Asia/Karachi`); helpers in `src/lib/dates.ts`.
- Brand colours and rules are in `src/app/globals.css` (gold only on dark; deep gold on light).
- UI kit in `src/components/ui/form.tsx` (`Button` with `pending` spinner that keeps its width, `buttonClass`,
  `Card`, `Chip`, `Bone` skeletons, `EmptyState`), plus `avatar.tsx`, `toast.tsx`, `brand/monogram.tsx`.
  Button variants: `primary` = gold, only for the one main action on a screen; `solid` = ivory ink for everyday
  saves. Scrollbars are hidden globally (scroll still works); wide content scrolls inside its own box (`fade-x`).
  The main column has `min-w-0`; keep it, or wide tables widen the page again.

## Environment (`.env.local`, never commit, don't print values)

`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`,
`SUPABASE_PUBLISHABLE_KEY` (unused), `SUPABASE_DB_URL` (session pooler, full DB access: used only to apply
migrations), `GEMINI_API_KEY` (Capture). Optional: `APP_TIMEZONE`, `SUPABASE_PROJECT_ID`, `LEAD_FORM_ORIGINS`,
`MAIN_SITE_URL`, `GEMINI_MODELS` (comma list tried in order, default `gemini-3.1-flash-lite,gemini-3.5-flash-lite`;
the old `GEMINI_MODEL` still works and goes first), `GROQ_API_KEY` (backup AI for Capture), `GROQ_MODEL`
(default `openai/gpt-oss-120b`).

## Applying migrations

Migrations are in `supabase/migrations/`. Apply with the Supabase CLI against `SUPABASE_DB_URL`, read
from the env inside a script so the URL is never printed:

```
node --env-file=.env.local <script that runs: npx supabase db push --yes --db-url "$SUPABASE_DB_URL">
```

The CLI records applied migrations, so only new files run. Never edit an applied migration; add a new one.

## CRM (spec v1, settled 29 Nov 2026, review after the 30-day outreach test)

Tables: `leads`, `activities` (every touch), `deals` (only after a call), `form_submissions`
(raw website payload + consent), `crm_options` (editable lists), view `lead_overview`
(lead + follow-ups done, first touch, last touch, stage flags).

- **Lists** live in `crm_options`. Quiet reasons, Industries, Offers and Lost reasons are edited at `/settings`
  (archived, never deleted). **Stages are fixed** since 2 Dec 2026: Settings shows them read-only and the
  option actions refuse stage rows; change them only with a migration. Stage behaviour comes from flags:
  `is_closed`, `needs_quiet_reason`, `is_start` (exactly one stage, New). **Never branch code on a label**;
  add a flag column instead. Fixed enums in code: lead source, activity type, audit status, deal status, country.
- **Rules** (enforced in the actions and in DB triggers): open leads need a next follow-up date; closed
  stages clear it; the quiet reason is cleared unless the stage needs one; option ids must belong to the
  right list; lost reason only on lost deals; deals can only be added after a Call activity (app rule).
- **Views**: `/crm` Today, `/crm/pipeline`, `/crm/quiet`, `/crm/leads` (search), `/crm/leads/new`,
  `/crm/leads/[id]` (edit, log activity with optional stage move + next follow-up, deals).
- **New leads** (Capture, manual form, website endpoint) always start at the `is_start` stage with a follow-up of
  today. `createLead` ignores any stage/date in the form; the new-lead form shows them as fixed text.
- **Website endpoint** `POST /api/public/leads`: JSON or form data. Fields: `name` (required), `email`,
  `website`, `need`, `found_via`, `form`, `page`, `utm_*` (or a `utm` object), `consent`, `_gotcha`
  (honeypot). Creates a Website lead at the start stage (New) with follow-up today, a Note activity
  from `need`, and a `form_submissions` row. CORS: `MAIN_SITE_URL` (+ www) and `LEAD_FORM_ORIGINS`.

Key files: `supabase/migrations/20261129000000_init.sql`, `20261202000000_fixed_stages.sql`, `src/features/crm/*`
(`queries.ts`, `actions.ts`, `website-lead.ts`, `parse.ts`, `constants.ts`, `components/`),
`src/app/(dashboard)/crm/**`, `src/app/api/public/leads/route.ts`.

## Outreach pipeline (settled 30 Nov 2026)

Full spec and both text formats: `docs/OUTREACH-PIPELINE.md`. Short version:

- Conversations are NOT handled in Core. A separate Claude Project ("outreach chat", one chat per prospect)
  writes messages and decides stage/follow-up. Core stores data. Free AI only (Gemini free tier, Groq free tier as
  backup), and only public profile text is sent to it.
- `/crm/capture` (the nav's single **New lead** button): paste profile + contact info (+ optional post). `capture/clean.ts` strips LinkedIn noise,
  `capture/extract.ts` pulls emails/links by regex (they win over AI; AI emails/websites not in the paste are
  dropped), `capture/ai.ts` runs the fallback chain (`gemini.ts`, `groq.ts`, shared prompt in `ai-shared.ts`) with a
  JSON response schema. Returns a draft that
  prefills `LeadForm` (new `initial` prop); nothing is saved until "Save lead". A skeleton replaces the paste box
  while parsing, then the filled form takes its place ("Back to paste" returns). Warns on duplicate LinkedIn
  URL or email. "Fill by hand" links to `/crm/leads/new`. If every AI fails, a toast explains each step in plain words.
- Lead page: **Copy card** (`card.ts`, plain text with the `lead: <uuid>` line, current stage labels and
  activity types) and an **Apply update** box that only accepts blocks for that lead.
- `/crm/update`: Apply update for any lead (found from `lead:`, id or LinkedIn URL).
  `core-update.ts` parses the block (pure, strict, no AI); `update-actions.ts` validates stage/quiet reason
  labels against `crm_options`, enforces the stage rules, updates the lead, then inserts activities (1 ms
  apart to keep order). `conversation_summary` replaces the old one.
- No schema change was needed.

## Next up

- Run one real Capture with Gemini removed or broken (e.g. a wrong `GEMINI_MODELS` id) to confirm Groq works
  live, including its strict JSON schema on gpt-oss-120b.
- Click through the new Capture flow once (skeleton, Back to paste, Fill by hand) and the read-only Stages card.
- Write `docs/HANDOFF-OUTREACH-PROJECT.md`: it is referenced here and in CLAUDE.md but missing from `docs/`.
- Set up the outreach Claude Project with `docs/HANDOFF-OUTREACH-PROJECT.md`.
- Import the old outreach Google Sheet into Core (CSV import), then stop using the sheet.
- Wire the ivoro.dev form to `POST /api/public/leads` (with a visible consent checkbox and a hidden `_gotcha` field).
- Add rate limiting to the public lead endpoint (only a honeypot today).
- Overview page: counts for Today, pipeline by stage, open deal value.
- Content: blog and reels CRUD, and `GET /api/public/content` for ivoro.dev.
- `git init` and a first commit.

## Log

### 3 Dec 2026 (AI fallback chain)

- Problem: Capture kept showing "Gemini is busy right now". That is Google's 503 (model overloaded), not our
  quota. Researched free limits: Flash-Lite about 15 requests/min and 500/day per model per project (developer
  readings of AI Studio, Oct 2026; Google no longer publishes them). Groq free on gpt-oss-120b: about 30/min,
  1,000/day, but 8K tokens/min (one or two parses a minute).
- Added a fallback chain in `capture/ai.ts`: each model in `GEMINI_MODELS` (3.1 Flash-Lite, then 3.5 Flash-Lite;
  a 503 is retried twice on the same model after 2 s and 6 s), then Groq. A model that hits its daily limit is
  skipped until midnight Pacific (in memory). A rejected key skips the rest of that provider. Gemini retries stop
  after 60 s so Groq still gets a turn. If everything fails, one toast lists what happened at each step.
- Split the old `gemini.ts`: shared prompt, error type and JSON cleanup in `ai-shared.ts`; `groq.ts` uses strict
  `json_schema` and falls back to `json_object` if the model doesn't support it. Gemini/Groq timeouts are 30 s.
- The review screen now says which AI filled it ("Filled by Groq (openai/gpt-oss-120b)").
- Checks: `tsc` clean on the capture and env files; 11 mocked chain tests passed (retries, model switch, daily
  skip, bad key, Groq JSON fallback, combined error, no keys, `GEMINI_MODEL` override). Not run against the live
  APIs. Full-project `tsc`/`eslint` not run (no `node_modules` in the cloud workspace).

### 2 Dec 2026 (UI pass)
- Rebranded the UI around the Ivoro identity: wordmark + "Core" in a sticky sidebar (top bar with sideways nav on
  mobile), nav icons, pill tabs for the CRM, warm `raised` surface, `danger`/`success` tones, radius hierarchy,
  split-ring monogram in empty states and as a watermark. Today opens with a greeting ("Good afternoon, Danish")
  and a plain sentence of who is waiting, with the one allowed glow.
- Leads: avatars with initials (gold ring when due), follow-up chips ("Today", "In 3 days", "2 days late"), a lead
  list that stacks on mobile instead of a wide table, a timeline on the lead page, stat strip, link pills.
- Layout fixes: `min-w-0` on the main column (the pipeline was widening the whole page), pipeline scrolls inside
  itself, scrollbars hidden, buttons keep their width while saving or copying, skeletons instead of "Loading...",
  `crm/loading.tsx` per page.
- Fixed two existing dev errors: the session check read the clock during prerender (now `await connection()` in
  `isLoggedIn`, and `export const instant = false` on the dashboard layout), and a hydration mismatch in the
  country select (Node says "Hong Kong SAR China", Chrome "Hong Kong"; pinned in `constants.ts`).
- Checks: `tsc` and `eslint` clean. Looked at Today, Pipeline, All leads, a lead page, Capture and Settings in the
  browser, dark and light, and at 390 px wide (no sideways overflow). Did not run a Gemini parse to see the
  skeleton and toast live.

### 2 Dec 2026 (error toast)
- Gemini failures in Capture now show a toast at the top (`src/components/ui/toast.tsx`) with a plain-language
  title and explanation, instead of a line above a half-filled form. `AiError` carries `title`, `retryable` and
  `retryAfter`. Retry appears only for errors where retrying can work, with a countdown for the per-minute limit.
  "Continue without AI" opens the form with links and email from the paste. Error list: `docs/OUTREACH-PIPELINE.md`.
- Checks: `tsc` and `eslint` clean; 13 mocked Gemini failures (429 minute/day, bad key, 400, 403, 404, 503,
  timeout, network, blocked, empty, garbled, no key) all map to the right message and retry flag. Not clicked
  through in a browser.

### 2 Dec 2026 (later)
- One **New lead** button in the CRM nav, going to Capture. Capture's **Fill by hand** now links to the manual form
  (`/crm/leads/new`, which links back). The old separate New lead / Capture buttons are gone.
- Parse with AI: a skeleton shaped like the lead form replaces the paste box while Gemini reads, then the filled
  form shows in its place. "Back to paste" keeps the pasted text.
- Stages are fixed. Migration `20261202000000_fixed_stages.sql` replaces `start_for` with `is_start` (unique, set on
  New) and was applied with the CLI. Live data had drifted (no outbound start, "First message sent" marked as the
  website start); the migration fixed it. Settings shows stages read-only; option actions refuse stage rows.
- Every new lead (Capture, manual form, website endpoint) starts at New with a follow-up of today, set on the
  server. The new-lead form shows both as fixed text. Removed the "Log a Message sent activity now" checkbox from
  the new-lead form (a New lead has no message yet; log it from the lead page or Apply update).
- Checks: `tsc` and `eslint` clean. Live DB: New is the only start stage, a test insert got New + today (deleted),
  a second start stage is rejected. The UI was not clicked through in a browser.

### 2 Dec 2026
- New outbound leads: the follow-up date now defaults to today (meaning "send the first message by") instead of
  today + 3, on Capture and New lead. The field was already required for open stages. The field hint says so
  for an outbound start stage. The starting stage itself is the `start_for = outbound` flag on a stage in
  Settings: set it on "New" (no code change).
- The outreach chat now decides stage and next follow-up after every message; the block is only sent when
  something changed. Card and block formats are unchanged.

### 30 Nov 2026
- Settled the outreach pipeline: Core stores data, the outreach Claude Project handles conversations, Gemini
  free tier (Flash-Lite) only parses profiles. Chose Gemini over Groq (small per-minute token caps on the free
  plan), OpenRouter free (50 requests/day) and Cerebras (free tier ended).
- Built Capture (`/crm/capture`, `src/features/crm/capture/*`), Copy card (`card.ts`, `copy-button.tsx`),
  Apply update (`core-update.ts`, `update-actions.ts`, `update-form.tsx`, `/crm/update`, box on the lead page).
  Added Capture and Apply update to the CRM nav. `GEMINI_API_KEY` / `GEMINI_MODEL` in env.
- Checks: `tsc` clean, `eslint` clean, `next build` passes (fonts stubbed only in the build sandbox). Parser
  tests on a sample LinkedIn paste and on good/bad update blocks passed. Gemini error handling tested with a
  mocked API (429, 404, bad key, empty, non-JSON, no key). Not yet run against the live database or a real key.
- Added `docs/IVORO.md` (business context), `docs/OUTREACH-PIPELINE.md` (flow + formats),
  `docs/HANDOFF-OUTREACH-PROJECT.md` (prompt to set up the outreach Claude Project).

### 29 Nov 2026
- Scanned the scaffold (Next 16 app with login, sidebar, theme, placeholder pages).
- Set up Supabase: `@supabase/supabase-js`, server-only client, hand-written DB types, env vars switched
  to the new key names (`SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY`).
- Built CRM spec v1: schema with editable lists and stage flags, triggers for the rules, `lead_overview`
  view, all CRM pages, settings list editor, website lead endpoint.
- Applied the migration to the live project with the Supabase CLI (`SUPABASE_DB_URL`). First tries failed
  because the password still had the template's `[ ]` brackets.
- Ran 18 end-to-end checks (rules, auto fields, access control, website endpoint, login redirect): all
  passed. Test data deleted; database has 0 leads and the seeded lists.
