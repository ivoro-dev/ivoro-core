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
- **Client portal control**: Clients area plus `/api/portal/*` for the separate portal app (`../client_portal`).
  **Planned 4 Dec 2026; M2.1 to M2.4 done 6 Dec; M3.1 (needs, approvals, files tables and storage bucket), M3.2 (admin needs and approvals), M3.3 (admin files), M3.4 (API for needs, approvals, files) and M3.5 to M3.8 (portal pages and the Milestone 3 check) done 7 Dec; M1.1 (repo and env), M1.2 (tables) and M1.3 (auth library, guard) and M1.4 (auth endpoints) done 5 Dec, M1.5 (Clients area) done 6 Dec.** One client has one project. Tasks and contract: `../client_portal/docs/MILESTONES.md`, `PORTAL-API.md`.

Business context (who Ivoro is, who it sells to, the rules): `docs/IVORO.md`.

## Current state (14 Dec 2026)

| Area | Status |
| --- | --- |
| Next.js app, auth, layout, theme | Done |
| Supabase connection + schema | Done, all three migrations applied to the live project |
| Client portal tables | `clients`, `portal_users`, `portal_sessions`, `portal_events`, `projects`, `milestones`, `updates`, `needs`, `approvals`, `files` live, plus private bucket `portal-files` |
| Clients area `/clients` | Done and checked live: add client, create login, reset passcode, disable, turn back on |
| Client portal API | Auth routes done and checked live (login, logout, me, passcode); project routes (M2.4) done and checked live; needs, approvals, files routes (M3.4) done and checked live |
| CRM (spec v1) | Done and tested end to end; "Added by" (Danish or Uswa) filters Today (14 Dec) |
| Website lead endpoint `POST /api/public/leads` | Done and tested; ivoro.dev form not yet wired to it |
| Capture `/crm/capture` (AI parser + regex) | Done, live-tested with a real Gemini key. The only way in (**New lead** button). AI fallback chain (3 Dec) mock-tested only: Groq not yet run with a real key |
| Copy card + Apply update `/crm/update` | Done, live-tested against Supabase |
| Stages | Fixed (not editable in Settings). Every new lead starts at New, follow-up today |
| CRM Overview `/crm` | Done (8 Dec): stats page, first CRM tab. Today moved to `/crm/today` |
| Dashboard home `/` | Placeholder |
| Content (blog, reels, `GET /api/public/content`) | Placeholder |
| Git | Repo on `main` |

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

## Tests

`npm test` runs `*.test.ts` with Node's own test runner (no extra packages). `tests/register.mjs` resolves `@/`
and extensionless imports; `server-only` is satisfied by `--conditions=react-server`. Only the portal and client logins have tests.
`fake-store.ts` is the in-memory database for them. `tests/portal-auth.live.mjs` checks the auth contract against a
running dev server and the live database, then removes its rows (run command at the top of the file).

## Client portal API

`/api/portal/*` is outside the admin login (`src/proxy.ts`), so **every route there must start with the guard**:
`requirePortalSession(request)` (returns the session or a 401 `Response`), or `checkPortalSecret(request)` for
login. Scope every query to `session.client.id`. Errors use `portalError()`. Passcodes are scrypt hashes; only
the SHA-256 of a session token is stored. A user of an archived client is treated as disabled.

Auth (`login.ts`, `account.ts`, `lockout.ts`, `store.ts`; routes are thin and wrapped in `handle()`):
5 wrong tries lock a username for 15 minutes, real or unknown (real: columns on `portal_users`, claimed before the
passcode is checked; unknown: replayed from `portal_events`). Failed tries don't expire on their own. 20 login tries
per IP per 15 minutes, counted from `portal_events`; the portal must send `x-portal-client-ip` on login.
**Core must run as one instance:** the per-IP limit and the unknown-username count hold under bursts only because
requests queue inside the process. On more instances, move both counts into the database first.

## Clients area (admin)

`src/features/clients/`: `logins.ts` (create, reset, disable, enable; tested with `fake-store.ts`), `store.ts`,
`queries.ts`, `actions.ts`. **`logins.ts` and `store.ts` don't check the admin session**: every action calls
`requireAuth()` first. One login per client (app rule, not a database one). Usernames: ASCII letters, digits,
`.`, `-`, `_`, up to 64, stored lowercase. Passcodes are 16 generated characters, shown once and never stored.
Reset and disable revoke all sessions; reset and enable clear the lockout. A client can't be edited, archived or
deleted from the UI yet. These admin actions are not written to `portal_events`.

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
- Client portal browser click-through of Milestone 3, then Milestone 4 (M4.1, M4.2, M4.3, M4.5 and M4.6 done; M4.4 (deploy) left). M4 clean-up must also delete stored bytes when a project is deleted, and pending files older than a day.
- Clients area: no way to edit or archive a client yet (not in any milestone task).

## Log

### 14 Dec 2026 (greeting name)

- Today's summary no longer reads "Dr..": `features/crm/first-name.ts` (3 tests) skips titles and never ends in a dot.
  `npm test` 103 passed; `tsc` and `eslint` clean; not looked at in a browser. `clients/welcome.ts` still takes the first word.

### 14 Dec 2026 (CRM "Added by")

- Leads have `added_by` (`danish` default, or `uswa`). Migration `20261214000000_lead_added_by.sql` adds it and recreates
  `lead_overview` (its `l.*` doesn't pick up new columns by itself). Applied to the live project; existing and website leads are Danish.
- **Added by** select on the new-lead forms and the lead page. The new-lead forms start on the saved choice and save every change
  (localStorage `ivoro-core:added-by`); editing a lead doesn't. **Today** has a Danish | Uswa switch on the same choice; list,
  counts, late warning and greeting name follow it. Other CRM views still show everyone's leads.
- Code: `features/crm/added-by.ts` (2 tests), `components/use-added-by.ts`, `added-by-field.tsx`, `person-view.tsx`.
  Both people's Today views are rendered on the server (`LeadTable` is server-only). Design: `docs/superpowers/specs/2026-12-14-added-by-design.md`.
- Checks: `npm test` 100 passed; `tsc` and `eslint` clean; live DB: default, chosen value, bad value refused, publishable key
  denied, temp rows removed. Browser: Today switch, new-lead form follows and saves the choice, choice survives a failed save,
  lead page change doesn't save it. **Not checked:** a successful save through the form, the Capture review form (same
  component), light mode, phone width. `next build` not run.

### 8 Dec 2026 (CRM Overview stats page)

- `/crm` is now **Overview** (first tab); the old Today page moved to `/crm/today`. Delete-lead now redirects to `/crm/leads`. No migration.
- Redesigned twice the same day (first a card grid, then too much text). Now visuals first, almost no sentences, no cards: headline ("29% replied" extra-light, huge) with "5 of 17" and a change arrow,
  the funnel as one gold ribbon that narrows (SVG, draws in once, `animate-reveal` in `globals.css`), then new leads (number + 30-day sparkline), reply to call (ring), open deals per currency,
  a stage donut with a colour per stage, "Leads by channel" and "Leads by industry" (one coloured segmented bar each, count and % per segment, all leads right now),
  reply-rate rings by channel and by industry (counts under each ring, faded under 3 contacted leads, best one gold), and a plain column chart for the last 14 days
  (ivory column = messages sent, gold = replies, the number on top of each, weekday and date below, "Today" marked). `stats.ts` gained `leadsPerDay` and `segments`.
  Category colours are `--chart-1..6` in `globals.css` (dark and light sets); stage colour is by position in the stage list so it stays the same across periods.
  Period links 30 days (default) / 90 days / All time (`?range=`): headline, ribbon, new leads, call ring, source and industry rings use leads *created* in the period, with change vs the period before;
  stage donut, segment bars and open deals are always "now"; the sparkline and the 14-day chart are fixed.
- Funnel rule: a lead gets the highest step its history proves (message or follow-up sent, reply, call, proposal or any deal, won deal) and counts for all steps before it. Reply rate = replied / contacted. Based on activities and deals, never stage labels.
- Design rules are in the comment at the top of `components/stats-view.tsx`: no cards or paragraphs, shapes only (ribbon, donut, rings, sparkline, dot chart), gold only for the funnel, replies and the best ring, big type extra-light, counts behind every %, rows under 3 contacted leads fade. Manrope only. No chart library.
- Code: `stats.ts` (pure, `computeStats`), `stats.test.ts` (9 tests), `getStats` in `queries.ts` (reads in pages of 1000), `components/stats-view.tsx`, `crm/page.tsx`, nav tab.
- Checks: `tsc` and `eslint` clean; stats tests pass. The latest versions (coloured donut, segment bars, column chart; before that rings and sparkline) were **not looked at in a browser** (Chrome stopped responding); the ribbon and dot chart were seen in the version before it. Not checked: light mode, phone width, All time.

### 8 Dec 2026 (client portal M4.6, demo client)

- Migration `20261208000000_demo_client.sql` (applied with the CLI): `clients.is_demo` (default false) and a unique index so there is at most one demo client.
- `/clients` has a **Create demo client** card until one exists: makes "Demo Client / Sample Studio (demo)" with login `demo` (passcode shown once, like any
  login) and a sample project: 3 milestones (one paid, one waiting for approval, one planned), 2 updates, 2 needs, 2 approvals (one pending). Dates are relative to
  today, all money is made up. The client list and page show a **Demo** chip; the client page has **Reset demo data** (puts the sample project back, keeps the login).
  Code: `demo-data.ts` (pure, 3 tests), `demo-seed.ts` (writes the rows), `demo.ts` + `createDemo` / `resetDemo` in `actions.ts` (session-checked), `components/demo-card.tsx`.
- Contract: `GET /api/portal/me` now returns `client.isDemo`. The portal shows a "Demo account. Everything here is sample data." note on every page (`DemoBanner`).
- Checks: `npm test` 89 passed; `tsc` and `eslint` clean; new `tests/demo.live.mjs` passed live (flag, second demo refused, seed twice = one project with the right rows,
  `/me` isDemo, counts), rows removed. It caught a real bug (a batch insert with mixed keys sent a null status), fixed. **The buttons are not clicked in a browser**;
  the demo client itself is not created yet in the live database: press the button once.
- Demo mode is a label only: nothing stops a real action on the demo login (approve, upload). Use Reset demo data after a call. Uploaded demo files are not
  removed by Reset (bytes stay in the bucket, see the clean-up item in Next up).

### 7 Dec 2026 (client portal M4.5, onboarding kit)

- The **Portal login** card on the client page has a **Copy welcome message** button (shown when a login exists and is not disabled).
  The message greets by first name, gives the portal link and username, says the passcode comes in a separate message and that they
  choose their own at first login. The passcode is never in it (the existing Copy passcode button stays separate). No migration.
- Code: `features/clients/welcome.ts` (pure, 2 tests), `login-card.tsx` (`welcome` prop), page passes it. New optional env
  `PORTAL_URL` (default `https://portal.ivoro.dev`, in `.env.example` and `src/lib/env.ts`).
- Checks: `npm test` 86 passed; `tsc` and `eslint` clean. **Not clicked in a browser** (clipboard not checked), `next build` not run.
  The wording is my draft: edit `welcome.ts` if it doesn't sound like you.

### 7 Dec 2026 (client portal M4.2, activity view)

- Client page (`/clients/[id]`) has an **Activity** card under the login: the last 30 `portal_events` for that client in plain
  words (logged in, wrong passcode, changed passcode, approved / asked for changes on "X", uploaded X, marked "X" as sent).
  No migration. Code: `getClientActivity` in `queries.ts`, `activity.ts` (pure wording), `components/activity-list.tsx`.
- **Found:** the enum values `approval_decided`, `file_uploaded` and `need_sent` existed but nothing wrote them, so the view
  would have shown logins only. `requests.ts` now logs them (`RequestStore.logEvent`): need sent only on the real open to sent
  change, the decision only when it was saved, the upload only the first time it becomes ready. If the log write fails the client's
  action still succeeds (error to the server log). Meta holds the title or name (200 chars) and the decision.
- Checks: `npm test` 84 passed (3 new); `tsc` and `eslint` clean; `portal-requests.live.mjs` now 38 live checks (3 new for events,
  incl. none for the other client), rows removed. **Not looked at in a browser**, `next build` not run. Old actions (before today) have no events.
- Not logged: admin actions (as noted in the Clients area section), and downloads.

### 7 Dec 2026 (client portal M4.1, security pass)

- Audited all 16 `/api/portal/*` routes. Every one starts with `requirePortalSession` (or `checkPortalSecret` for login), scopes by
  `session.client.id`, checks ids as UUIDs (anything else is the same 404 as another client's id), caps text fields and bodies.
  Upload: 25 MB cap in the route, the database and the bucket. Sessions are revoked on passcode change (others), reset and disable
  (live-checked in M1.5 and `portal-auth.live.mjs`).
- Changed: `request.ts` refuses a body whose declared `content-length` is over 40 KB before reading it (new test). Portal
  `next.config.ts` now sends CSP (`frame-ancestors 'none'`, `connect-src` allows `*.supabase.co` for the signed upload PUT), `Referrer-Policy: no-referrer`,
  `nosniff`, `X-Frame-Options: DENY`, Permissions-Policy, HSTS (production only), and drops `X-Powered-By`.
- Results: `npm test` 81 passed; `tsc` and `eslint` clean; live scripts all passed (auth 34, projects 12, requests 35); headers seen with `curl -I` on the
  portal dev server.
- Left as they are (my calls): data routes don't refuse a user who still has `mustChangePasscode` (the portal redirects; they already hold the
  passcode, so it is a UX rule, not a boundary); chunked bodies with no `content-length` are still read before the 10 KB check; the CSP keeps
  `'unsafe-inline'` for scripts (Next's inline bootstrap, a nonce would make pages dynamic).
- **Not checked:** the production-mode CSP and HSTS (dev only), and a browser click-through to see CSP blocks nothing (uploads, downloads).
  Do both in M4.4.

### 7 Dec 2026 (client portal M3.8, Milestone 3 check)

- No Core source changed. `tests/portal-requests.live.mjs` gained 5 checks for files Ivoro uploads (client lists, downloads;
  other client and `complete` get 404). All live checks pass; `npm test` 80 passed; `tsc` and `eslint` clean; test data removed.
  Milestone 3 is complete apart from the browser click-through. Details in the portal's PROGRESS.

### 7 Dec 2026 (client portal M3.7, portal only)

- The portal has the Files page and real counts on the Overview. No Core code changed. Details in the portal's PROGRESS.

### 7 Dec 2026 (client portal M3.6, portal only)

- The portal has the What we need page (checklist, upload into a need, Mark as sent). No Core code changed. Not run in a
  browser yet. Details in the portal's PROGRESS.

### 7 Dec 2026 (client portal M3.5, portal only)

- The portal has the Approvals page. No Core code changed. Checked against this app with a temporary client (approve, request
  changes, 409, download route errors), rows removed. Details in the portal's PROGRESS.

### 7 Dec 2026 (client portal M3.4)

- Seven routes from `PORTAL-API.md`: `GET projects/:id/needs|approvals|files`, `POST needs/:id/sent`, `POST approvals/:id/decision`,
  `POST files/upload-url`, `POST files/:id/complete`, `GET files/:id/download`. No migration. `counts` on the project detail are now real.
  Code: `features/portal/requests.ts` (handlers), `request-store.ts` (database and storage, swappable in tests), `request-shapes.ts`
  (pure), routes under `src/app/api/portal/`. `readJson()` added to `request.ts`.
- Contract details I settled (written into `PORTAL-API.md`): only ready files are listed; `approvals[].file` is the first attached
  file or null; sent twice is `200`, sent after done is `409`; decision note optional for approve, required for changes (2000 chars);
  two simultaneous decisions: one `200`, one `409` (one UPDATE that only matches while pending); the client can complete only their own
  uploads; storage path is `client/<clientId>/project/<projectId>/<fileId>-<safeName>`; a failed signed URL removes the pending row.
- Checks: `tsc` and `eslint` clean; `npm test` 80 passed (13 new in `requests.test.ts`); new `tests/portal-requests.live.mjs` passed
  30 live checks against the dev server, database and bucket (real PUT to the signed URL, 5-minute download link returning the bytes,
  26 MB + 1 refused, every cross-client id 404, concurrent decisions), test rows and objects removed. `next build` not run.
- Found: deleting a login that has decided an approval fails (the "decision is final" trigger blocks the `set null` on `decided_by`).
  Nothing deletes logins today (disable only); if that ever changes, delete the project first or relax the trigger in a migration.

### 7 Dec 2026 (client portal M3.3)

- Project page has a **Files** section above Updates: upload (optional "attach to" an approval or request, which covers the
  optional file on an approval M3.2 left out), one list of files both ways with who sent it, size, date and what it is
  attached to, Download, and Delete for Ivoro's own uploads. No migration.
- How it works: the browser asks `startUpload` (inserts a `pending` row, returns a signed upload URL), PUTs the bytes
  straight to the private bucket (a server action body is too small for 25 MB), then `completeUpload` checks the object
  exists and sets `ready`. Download makes a 5-minute signed link under the real name. Delete removes the stored bytes
  first, then the row; the client's files can't be deleted from here (my call). A failed upload leaves a `pending` row
  that shows as "Upload unfinished" and can be deleted. Code: `file-actions.ts`, `files.ts` (pure), `getFiles`,
  `components/file-upload`, `file-list`.
- Checks: `tsc` and `eslint` clean; `npm test` 70 passed (3 new for names, paths, sizes); live bucket: signed upload,
  PUT without extra headers, list, signed download with the file name, remove all worked (test object removed).
  **Not clicked through in a browser**, the actions themselves (session-checked) not run live, `next build` not run.

### 7 Dec 2026 (client portal M3.2)

- Project page (`/clients/[id]/project`) now has **Approvals** and **What we need from the client** sections, above Updates.
  Needs: add (title, details, due date), edit, Mark done / Reopen, delete. Approvals: request (title, details, link,
  optional milestone), edit while pending, delete (with confirm), and the client's decision, note, who and when.
  No migration. Code: `request-actions.ts`, `getNeeds` / `getApprovals` in `queries.ts`, `components/need-*`, `approval-*`.
- My calls: **the optional file on an approval is not in M3.2**, it needs the upload code of M3.3 (the link field covers
  it until then). A decided approval can't be edited in the UI (the database only freezes the decision fields; this
  keeps the thing they decided on from changing). Reopen sets a need back to `open`. The action checks the chosen
  milestone belongs to the project (the database does not).
- Checks: `tsc` and `eslint` clean; `npm test` 67 passed; live DB: the decision join returns the client's name, an
  edit of a decided approval matches no row, a need goes to done, test rows removed. **Not clicked through in a
  browser**, no new unit tests (no pure logic), `next build` not run.

### 7 Dec 2026 (client portal M3.1)

- Migration `20261207000000_portal_needs_approvals_files.sql` (applied with the CLI): `needs`, `approvals`, `files`,
  enums `need_status`, `approval_status`, `file_uploader`, `file_upload_status`, and the private bucket `portal-files`
  (25 MB limit, not public). Same access rules as the other portal tables. Types updated in `database.types.ts`.
- Database rules: a decision has a time and a time means decided; changes requested needs a note; **a decided approval
  can't change** (trigger); file size is 1 byte to 25 MB; storage path is unique; a file belongs to a need or an
  approval, not both. Deleting a project removes its needs, approvals and files rows; deleting a need or approval
  keeps its files (link cleared); deleting a milestone keeps its approvals.
- My calls: `approvals.decided_by` is a `portal_users` id (the API turns it into a name for `decidedBy`); a need's
  `done` is set by admin, `sent` by the client. Deleting a project or file row **does not delete the stored bytes**:
  M3.3 and the M4 clean-up must remove storage objects themselves. The database does not check that an approval's
  milestone belongs to the same project: M3.2 must.
- Checks: 20 live checks passed (defaults, every rule above, publishable key denied, bucket private with 25 MB, signed
  upload URL created, public URL refused, cascade), test rows removed; `tsc` clean. `eslint` and `next build` not run.

### 7 Dec 2026 (client portal M2.8, Milestone 2 check)

- No Core code changed. Core tests, live script and lint all pass; cross-client 404s confirmed in the browser. Milestone 2 is complete. Details in the portal's PROGRESS.

### 7 Dec 2026 (client portal M2.7, portal only)

- The portal has the Updates page. No Core code changed. Details in the portal's PROGRESS.

### 6 Dec 2026 (client portal M2.4)

- Read-only routes: `GET /api/portal/projects`, `/projects/:id`, `.../milestones`, `.../updates`, exactly as in
  `PORTAL-API.md` (no contract change). No migration. Each starts with `requirePortalSession` and looks the project
  up by `client_id = session.client.id` and id, so another client's id, a missing id and a malformed id all give
  `404 not_found`. Updates: published only, newest first.
- My calls: `currentMilestone` is the first milestone by position that is not `approved` (null if none);
  `counts` are `0` until Milestone 3; a client with no project gets `{ projects: [] }`.
- Code: `features/portal/projects.ts` (handlers), `project-reader.ts` (database reads, swappable in tests),
  `project-shapes.ts` (row to JSON, pure), routes under `src/app/api/portal/projects/`.
- Checks: `npm test` 67 passed (6 new); `tsc` and `eslint` clean; new `tests/portal-projects.live.mjs` passed 12 live
  checks against the dev server and database (two clients, cross-client 404s, drafts hidden, bad secret/token),
  test rows removed. `next build` not run.

### 6 Dec 2026 (client portal M2.3)

- Updates composer on the project page (`/clients/[id]/project`, below the milestones). Write a new update with
  **Save draft** or **Publish**; each update in the list has Edit (text only), Publish / Unpublish and Delete.
  No migration. Draft = `published_at` null. Publishing stamps the current time; editing keeps the date; unpublishing
  clears it, so publishing again moves it to the top of the client's list (my call). Text is required, up to 5000 characters.
- Code: `project-actions.ts` (`addUpdate`, `updateUpdate`, `publishUpdate`, `unpublishUpdate`, `deleteUpdate`, all through
  `crmDb()` and scoped to the project id), `queries.ts` (`getUpdates`), `components/update-form`, `update-list`.
- Checks: `npm test` 61 passed; `tsc` and `eslint` clean; live DB: draft default, blank refused, publish, unpublish, wrong
  project edits nothing, publishable key denied, cascade on project delete (test rows removed). **Not clicked through in a
  browser** (dev server not running), no new unit tests (no pure logic to test), `next build` not run.

### 6 Dec 2026 (client portal M2.2)

- Admin for projects and milestones. Client page has a **Project** card (create or edit: name, status, phase, next
  step, dates). `/clients/[id]/project` is the milestone editor: add, edit (scope, amount, currency, status, due date,
  payment status and link, paid date), up/down reorder, delete. Marking paid with no date uses today; any other
  payment status clears the date (the database rule). Money is typed as decimals and stored as cents.
- Migration `20261206000001_reorder_milestones.sql` (applied with the CLI): `reorder_milestones(project, ids[])`, one
  call is one transaction, so swaps get past the deferred unique rule. Service role only.
- Code: `features/clients/project-actions.ts`, `projects.ts` (pure helpers), `queries.ts`, `components/project-form`,
  `milestone-form`, `milestone-list`. Every action goes through `crmDb()` (session check) and scopes milestone
  edits to the project id.
- Checks: `npm test` 61 passed (4 new); `tsc` and `eslint` clean; live DB: reorder works, missing or duplicate ids
  refused, publishable key denied (test rows removed). **Not clicked through in a browser**, and `next build` not run.

### 6 Dec 2026 (client portal M2.1)

- Migration `20261206000000_portal_projects.sql` (applied with the CLI): `projects` (one per client: unique
  `client_id`), `milestones`, `updates`, enums `project_status`, `milestone_status`, `payment_status`. Same access
  rules as the CRM. Types updated in `database.types.ts`.
- Database rules: paid means a `paid_on` date and a date means paid; amount is integer cents, not negative;
  currency is three capital letters (default **USD**, my guess, change if Ivoro bills in another); a client with a
  project can't be deleted; an update with `published_at` null is a draft; deleting a project removes its
  milestones and updates.
- **Reordering milestones:** `(project_id, position)` is unique but deferred, which only helps inside one
  transaction. Two separate updates that swap positions are refused (checked). M2.2 must reorder through one
  database function (or a transaction), not row by row.
- Checks: 15 live checks passed (defaults, one project per client, the rules above, publishable key denied), test
  rows removed; `tsc` clean. `eslint` and `npm test` re-run only for lint (see end of session).

### 6 Dec 2026 (client portal M1.8, Milestone 1 check)

- No Core code changed. `npm test` 57 passed; `tsc` and `eslint` clean in both apps; live auth script all passed
  (test rows removed). Browser click-through done only in part; details and gaps in the portal's PROGRESS.
- Milestone 1 is complete.

### 6 Dec 2026 (client portal M1.7, portal only)

- The portal has login, forced passcode change and logout. No Core code changed. Checked in the browser against
  this app with a temporary client (reset, disable, lockout), then removed it and its rows.

### 6 Dec 2026 (client portal M1.6, portal only)

- The portal now has the UI kit, env check and server-only Core client. No Core code changed. Details in the
  portal's PROGRESS. Its dev page got `401 no_session` from the running Core.

### 6 Dec 2026 (client portal M1.5)

- Added the **Clients** area (`/clients`, `/clients/[id]`) and its nav item. No migration. Built without a design
  doc (asked to just build it).
- Added beyond the task text: "Turn login back on", and one login per client.
- Typed the `clients` to `leads` relationship in `database.types.ts`. `CopyButton`'s fallback label is now generic.
- Checks: `npm test` 57 passed; `tsc` and `eslint` (src, tests) clean. In the browser against the live database:
  added a client, created a login, reset, disabled, turned back on. Through the portal API: new passcode logs in;
  after reset the old session and passcode are refused; disabled gives `401 disabled`; turning back on does not
  revive the old session. No sideways overflow at 390 px. Test rows removed.
- Not checked: linking a CRM lead, the Copy button's clipboard, light mode. `next build` not run.

### 5 Dec 2026 (client portal M1.4)

- Added `POST /api/portal/auth/login`, `/auth/logout`, `/auth/passcode` and `GET /api/portal/me`, with lockout,
  per-IP limit and events. No migration. Design and plan: `docs/superpowers/`.
- Contract changed first (`PORTAL-API.md`): login sends `x-portal-client-ip`; `400 bad_request`, `500 server_error`;
  `423 locked` also on passcode change, with `retryAt` inside `error`; unknown usernames lock like real ones.
- A final review found two ways to tell a real username from an unknown one (`retryAt` format and timing) and an IP
  limit that simultaneous requests got past. All three fixed, tests first.
- Left as they are (minor): no index on the `meta->>` lookups (add with the next migration); unknown-username history
  capped at 500 tries; the body is read before its size is checked; a right 5th try shows as locked for a moment.
- Checks: `npm test` 41 passed; live script 34 checks passed against the dev server and live database, test rows
  removed; `tsc` and `eslint` (src, tests) clean. `next build` not run.

### 5 Dec 2026 (client portal M1.3)

- Decision: for now one client has one project.
- Added `src/features/portal/` (`auth.ts`, `guard.ts`, `errors.ts`) and typed the portal joins in
  `database.types.ts`. `src/proxy.ts` now lets `/api/portal/` through to the guard.
- Added `npm test` (Node test runner) with 15 tests: hash and verify, tokens, wrong or missing secret, unknown,
  expired, revoked, disabled, archived client.
- Checks: tests pass; the guard against the live database passed 6 checks (test rows removed); on the dev server
  `/api/portal/me` gets past the proxy (404, no route yet) while `/api/other` and `/api/portalx` still get 401;
  `tsc` and `eslint` clean. `next build` not run.

### 5 Dec 2026 (client portal M1.2)

- Migration `20261205000000_portal_clients.sql` (applied with the CLI): `clients`, `portal_users`,
  `portal_sessions`, `portal_events` and the `portal_event_type` enum. Same access rules as the CRM.
- Database rules: usernames must be stored trimmed and lowercase and are unique; session token hashes are unique;
  a client with logins can't be deleted (archive it); deleting a login removes its sessions and keeps its events.
- Not in the database, so Core must do it: revoking sessions on disable or passcode reset (M1.4, M1.5).
- Hand-written types updated in `database.types.ts`.
- Checks: 26 live checks passed (secret key reads, publishable key denied, constraints, defaults, deletes) and the
  test rows were removed; RLS on with no policies (read-only query); `tsc` and `eslint` clean.

### 5 Dec 2026 (client portal M1.1)

- `PORTAL_API_SECRET` added to `.env.local` (same value as the portal) and `.env.example`. The portal is now its
  own git repo and runs on 3001 next to Core on 3000. No Core code changed.

### 4 Dec 2026 (client portal planned)

- Planned the Client Portal as a separate app in `D:\ivoro\client_portal` (portal.ivoro.dev). Core owns the data
  and exposes `/api/portal/*`; the portal holds no DB keys. 4 milestones in `../client_portal/docs/MILESTONES.md`;
  [Core] tasks there (migrations, auth endpoints, Clients area) are Core work and get logged here.
- Added a "Client portal" section to CLAUDE.md. `D:\ivoro\ivoro-platform.code-workspace` opens both apps.
- No Core code changed.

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
