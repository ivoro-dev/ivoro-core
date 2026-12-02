# Ivoro: business context

Read this to understand who this app is for and why it works the way it does. The settled business
decisions live in the "Ivoro HQ" Claude Project (niche, ICP, offer, missing.md). This file is a short copy
for coding sessions. If they disagree, the Project wins. Last synced: 30 Nov 2026.

## The founder

Rana Danish runs Ivoro alone. He is a software engineering student at COMSATS Lahore, so time is limited and
the tools must be fast. He builds AI agents and web apps himself. Timezone: Asia/Karachi.

## What Ivoro is

A remote development studio for owner-led service businesses. Website: ivoro.dev. Always presented as a
studio ("we"), but never claiming a bigger team, office or client list than it has.

Services: AI agents, automations and integrations, websites and AI visibility, custom software and web apps,
care and support.

Principles: real engineering, built on the client's own accounts, the client owns everything, AI drafts and the
client approves.

## Who we sell to

- **Niche:** founder-led service businesses with 1 to 5 people that sell through calls and deliver custom client
  work, but still run on the founder's memory, DMs and scattered tools.
- **Beachhead (first cold outreach):** creative and marketing studios: branding, social media, content, video,
  performance marketing. Not web design or development studios.
- **Countries:** US, UK, Canada, Australia, Ireland, English-first Europe (Netherlands, Nordics).
- **ICP must-haves:** founder-led and posts as themselves, team of 2 to 6 (or solo with contractors), 2+ years in
  business, 5 to 20 active clients, can pay $2k or more.
- **Disqualify:** under a year old, sells automation/AI/dev themselves, 15+ people with an ops manager, founder
  silent online, can't hold a call in English.

## The offer: Business HQ

One dashboard where the founder runs everything that isn't their craft, built around how they work, and they
own it. Fixed core (CRM, website control, email to their list, core automations, an inquiry agent) plus modules
picked on the call. Core $2,500 founding price, modules $500 / $1,000 / $1,500. Paid per milestone, no upfront.

Ivoro Core (this app) is also the live demo: "we run our own studio on the same kind of system."

## How Ivoro gets clients

1. **Outbound (main source):** cold LinkedIn conversations. Rana comments on a prospect's posts, they reply,
   he sends a connection request, they accept. Only connected people go into the CRM.
2. **Inbound:** the form on ivoro.dev posts to `POST /api/public/leads`.
3. **The way in:** a free audit (website, AI visibility, inquiry response) that earns a call. On the call he
   maps their week and scopes a Business HQ.

Current test: the 30-day outreach test, about 100 studio founders, pass mark 5 calls and 1 paid project. The
CRM's stage, source and follow-up data is how that test gets measured, so keep it accurate.

## Rules that affect the product

- Never invent results, testimonials or case studies. Never promise rankings, traffic or leads.
- Never name or shame businesses from tests in public.
- Free AI providers only for now (Gemini free tier for parsing). Only public profile text goes to them, never
  conversation text.
- Conversations are handled in a separate Claude Project ("outreach chat"), not in this app. See
  `docs/OUTREACH-PIPELINE.md`.
- Writing style for anything user-facing: plain English, short, no em dashes, no buzzwords.
