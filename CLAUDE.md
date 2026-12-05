# Ivoro Core

Start every session by reading the progress log below: what is built, how it works, and what is next.

@docs/PROGRESS.md

For business context (who Ivoro is, who it sells to, product rules), read `docs/IVORO.md`.
For anything touching Capture, the prospect card or the CORE-UPDATE block, read `docs/OUTREACH-PIPELINE.md`
first: the card and block formats are a contract with the outreach chat. Change them only together with
that doc and `docs/HANDOFF-OUTREACH-PROJECT.md`.

## Client portal

The Client Portal (`../client_portal`, portal.ivoro.dev) is controlled from Core and reads data only through
Core's `/api/portal/*` routes. Before touching those routes, the portal tables or the Clients area, read
`../client_portal/docs/PORTAL-API.md` (the contract) and `../client_portal/docs/MILESTONES.md` (the task list).
Portal tasks tagged [Core] are tracked there; log them here too.

## Keep the log current

At the end of any session that changes the project, update `docs/PROGRESS.md`:
add a dated entry under "Log", and adjust "Current state" and "Next up".
