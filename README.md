# Ivoro Core

Internal system behind Ivoro. Hosted at https://core.ivoro.dev.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Database (Supabase)

1. Fill `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (and `SUPABASE_PROJECT_ID`) in `.env.local`.
2. Apply the schema: paste `supabase/migrations/*.sql` into the Supabase SQL Editor and run it,
   or with the CLI: `npx supabase link --project-ref <id>` then `npx supabase db push`.
3. After schema changes, regenerate types: `npx supabase login`, then `npm run db:types`.

Use `getSupabase()` from `@/lib/supabase` in server code only. It uses the secret key and
bypasses RLS. RLS is on with no policies, so the public anon key cannot read or write anything.

## CRM

Spec v1 (29 Nov 2026). Leads, Activities (every touch), Deals (only after a call).

- Views: `/crm` Today (open leads due today or earlier), `/crm/pipeline`, `/crm/quiet`, `/crm/leads`.
- Editable lists (Stages, Quiet reasons, Industries, Offers, Lost reasons) live in the `crm_options` table and are
  edited in `/settings`. Stage behaviour comes from flags on each stage: _closes lead_, _needs quiet reason_,
  _start for website / outbound leads_. Options are archived, never deleted.
- Rules enforced in the app and in the database: open leads need a next follow-up date; closed stages clear it;
  the quiet reason is cleared when the stage doesn't need one.
- Follow-ups done, first touch and last touch are computed from activities (`lead_overview` view).
- "Today" uses `APP_TIMEZONE` (default `Asia/Karachi`).

### Outreach: Capture, Copy card, Apply update

Spec: `docs/OUTREACH-PIPELINE.md`. `/crm/capture` turns a pasted LinkedIn profile into a lead (Gemini free tier with Groq as backup,
needs `GEMINI_API_KEY` and ideally `GROQ_API_KEY`; "Fill by hand" works without it). The lead page has **Copy card** for the outreach
chat and an **Apply update** box for the chat's `CORE-UPDATE` block; `/crm/update` applies a block to any lead.

### Website form → `POST /api/public/leads`

JSON or form data: `name` (required), `email`, `website`, `need`, `found_via`, `form`, `page`,
`utm_source|medium|campaign|term|content` (or a `utm` object), `consent`, and `_gotcha` (hidden honeypot, leave empty).
Creates a Website lead at the website start stage with follow-up today, a Note activity with `need`, and a
`form_submissions` row with the raw payload and consent. CORS allows `MAIN_SITE_URL` (+ www) and any
`LEAD_FORM_ORIGINS` (comma-separated).

## Structure

```
src/
  app/
    (auth)/login/          Sign-in page
    (dashboard)/           Logged-in area with sidebar
      page.tsx             Overview
      crm/                 Leads and prospects
      content/blog/        Blog posts for ivoro.dev
      content/reels/       Reels for ivoro.dev
      settings/
    api/public/
      leads/               POST: lead form on ivoro.dev sends here
      content/             GET: ivoro.dev pulls published content
  components/
    layout/                Sidebar, shells
    ui/                    Reusable UI pieces
  features/
    crm/                   CRM types, queries, actions, components
    content/               Blog and reel types, queries, actions, components
  config/site.ts           App name, URLs, sidebar nav
  lib/                     Helpers and env
  types/                   Shared types
```

Rule: feature logic lives in `src/features/<name>`. Pages in `src/app` stay thin and import from there.
