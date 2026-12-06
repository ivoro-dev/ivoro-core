-- Client portal: projects, milestones and updates (M2.1, 6 Dec 2026).
-- Data model: ../client_portal/docs/PLAN.md. Same access rules as the CRM:
-- RLS on, no policies, only the secret key (service_role) can read or write.
-- Needs, approvals and files come in Milestone 3.

create type project_status as enum ('planning', 'active', 'paused', 'done');
create type milestone_status as enum ('planned', 'in_progress', 'awaiting_approval', 'approved');
create type payment_status as enum ('unpaid', 'invoiced', 'paid');

-- A client's piece of work. One project per client (unique client_id) for now.
create table projects (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null unique references clients (id),
  name        text not null check (length(trim(name)) > 0),
  status      project_status not null default 'planning',
  phase       text,       -- plain words shown to the client, e.g. "Design"
  next_step   text,       -- plain words shown to the client
  started_on  date,
  target_date date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger projects_updated_at before update on projects
  for each row execute function set_updated_at();

-- A paid step of a project. Money is integer cents plus a currency code.
create table milestones (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references projects (id) on delete cascade,
  position        integer not null check (position >= 0),
  title           text not null check (length(trim(title)) > 0),
  scope           text,
  amount_cents    integer not null default 0 check (amount_cents >= 0),
  currency        text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  status          milestone_status not null default 'planned',
  payment_status  payment_status not null default 'unpaid',
  payment_url     text,
  due_on          date,
  paid_on         date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- Paid means a paid date, and a paid date means paid.
  constraint milestones_paid_on_matches check ((payment_status = 'paid') = (paid_on is not null)),
  -- Order is checked at the end of a statement or transaction, so milestones can swap places.
  constraint milestones_position_unique unique (project_id, position) deferrable initially deferred
);

create trigger milestones_updated_at before update on milestones
  for each row execute function set_updated_at();

-- Progress posts. Not visible to the client until published_at is set.
create table updates (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects (id) on delete cascade,
  body          text not null check (length(trim(body)) > 0),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index updates_project_idx on updates (project_id, published_at desc);

create trigger updates_updated_at before update on updates
  for each row execute function set_updated_at();

-- Access: server (service_role / secret key) only ------------------------------

alter table projects   enable row level security;
alter table milestones enable row level security;
alter table updates    enable row level security;

revoke all on projects, milestones, updates from anon, authenticated;

grant select, insert, update, delete on projects, milestones, updates to service_role;
