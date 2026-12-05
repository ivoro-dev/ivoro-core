# Portal auth endpoints (M1.4): design

Approved 5 Dec 2026. Contract: `../client_portal/docs/PORTAL-API.md` "Auth". Task: `../client_portal/docs/MILESTONES.md` M1.4.

## Intent

The portal can log a client in, read who they are, change their passcode and log them out, without letting
anyone guess passcodes or learn which usernames exist.

## Goals, non-goals

- Goals: the four auth routes answer every case in the contract; lockout, per-IP limit and events work.
- Non-goals: the Clients admin area (M1.5), any portal UI (M1.6, M1.7), a migration.
- Anti-goal: any answer, or its timing in an obvious way, that tells a real username from an unknown one.

## Approaches (where the per-IP count lives)

| Option | Trade-off |
| --- | --- |
| Count login events in `portal_events` (**picked**) | Survives restarts, no migration. A query per login; parallel requests can overshoot the limit slightly |
| In memory | Simplest, but resets on restart and is per instance |
| New table or SQL function | Exact and atomic, but a migration for very little traffic |

## Decided

- The portal sends `x-portal-client-ip` on login. Change `PORTAL-API.md` first; note it on M1.6.
- IP limit: 20 login tries per IP per 15 minutes, counted from `portal_events`.
- Unknown usernames lock after 5 failed tries too, and take about as long to answer.
- `401 disabled` is only given after a correct passcode.
- Parallel guesses cannot get past the 5-try count for a real account.
- A wrong `current` on passcode change counts toward the lockout.
- A new passcode has 10 or more characters and differs from the current one.
- Logic in `src/features/portal/`, thin route files, unit tests, then a script that runs the contract's auth checks
  against the dev server and removes its test rows.

## Left to the builder

File layout, event `meta` shape, maximum input lengths, messages (plain English, safe to show a client).
