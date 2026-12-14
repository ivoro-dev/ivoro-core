# "Added by" on leads (approved 14 Dec 2026)

**Why:** one admin login, two people (Danish, Uswa). Each wants to work their own follow-ups.

**Behaviour**
- Every lead has `added_by`: Danish (default) or Uswa. Existing and website-form leads are Danish.
- Add lead (Capture and manual form): "Added by" select, preset to the saved choice, else Danish.
  Changing it saves to localStorage at once.
- Today: a Danish | Uswa switch using the same saved choice. List, counts, late warning and greeting name follow it.
- Edit lead: the field can be corrected; this does not change the saved choice.
- Overview, Pipeline, Gone quiet, All leads: unchanged (everyone's leads).

**Approaches**
- Filter on the client from all due leads (picked): honours localStorage, instant switching, tiny data set.
- Cookie read by the server: no flash on load, but not the localStorage asked for.

**Database:** new migration adds `leads.added_by` (not null, default `danish`, check danish/uswa) and recreates
`lead_overview` (its `l.*` was expanded when created, so it would not show the new column). Applied to the live project.

**Non-goals:** separate logins, per-person stats, showing the author in lead lists, the outreach card/block formats.
