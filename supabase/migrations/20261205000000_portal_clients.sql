-- Client portal: clients and logins (M1.2, 5 Dec 2026).
-- Data model: ../client_portal/docs/PLAN.md. Same access rules as the CRM:
-- RLS on, no policies, only the secret key (service_role) can read or write.

create type portal_event_type as enum
  ('login', 'login_failed', 'passcode_changed', 'approval_decided', 'file_uploaded', 'need_sent');

-- A paying client. Archived, never deleted.
create table clients (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid references leads (id) on delete set null, -- the CRM lead it came from, if any
  name         text not null check (length(trim(name)) > 0),
  company      text,
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index clients_lead_idx on clients (lead_id);

create trigger clients_updated_at before update on clients
  for each row execute function set_updated_at();

-- A person who can log in to the portal. Disabled with disabled_at.
create table portal_users (
  id                    uuid primary key default gen_random_uuid(),
  client_id             uuid not null references clients (id),
  -- Stored trimmed and lowercase, so unique means unique to the person typing it.
  username              text not null unique
                          check (username <> '' and username = lower(regexp_replace(username, '^\s+|\s+$', '', 'g'))),
  passcode_hash         text not null,
  display_name          text not null check (length(trim(display_name)) > 0),
  email                 text,
  must_change_passcode  boolean not null default true,
  failed_attempts       integer not null default 0 check (failed_attempts >= 0),
  locked_until          timestamptz,
  last_login_at         timestamptz,
  disabled_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index portal_users_client_idx on portal_users (client_id);

create trigger portal_users_updated_at before update on portal_users
  for each row execute function set_updated_at();

-- Login sessions. Only the SHA-256 hash of the token is stored.
create table portal_sessions (
  id              uuid primary key default gen_random_uuid(),
  portal_user_id  uuid not null references portal_users (id) on delete cascade,
  token_hash      text not null unique,
  expires_at      timestamptz not null,
  revoked_at      timestamptz,
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now()
);

create index portal_sessions_user_idx on portal_sessions (portal_user_id);

-- Activity log. Both ids are optional: a failed login may match no user.
create table portal_events (
  id              uuid primary key default gen_random_uuid(),
  portal_user_id  uuid references portal_users (id) on delete set null,
  client_id       uuid references clients (id) on delete set null,
  type            portal_event_type not null,
  meta            jsonb not null default '{}',
  created_at      timestamptz not null default now()
);

create index portal_events_client_idx on portal_events (client_id, created_at desc);
create index portal_events_user_idx on portal_events (portal_user_id);

-- Access: server (service_role / secret key) only ------------------------------

alter table clients         enable row level security;
alter table portal_users    enable row level security;
alter table portal_sessions enable row level security;
alter table portal_events   enable row level security;

revoke all on clients, portal_users, portal_sessions, portal_events from anon, authenticated;

grant select, insert, update, delete on clients, portal_users, portal_sessions, portal_events to service_role;
