-- Client portal: needs, approvals, files and the private storage bucket (M3.1, 7 Dec 2026).
-- Data model: ../client_portal/docs/PLAN.md, routes: ../client_portal/docs/PORTAL-API.md.
-- Same access rules as the rest: RLS on, no policies, only the secret key (service_role) can read or write.

create type need_status as enum ('open', 'sent', 'done');
create type approval_status as enum ('pending', 'approved', 'changes_requested');
create type file_uploader as enum ('ivoro', 'client');
create type file_upload_status as enum ('pending', 'ready');

-- Something Ivoro needs from the client ("What we need from you").
-- open: asked. sent: the client says they sent it. done: Ivoro confirmed.
create table needs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects (id) on delete cascade,
  title       text not null check (length(trim(title)) > 0),
  details     text,
  status      need_status not null default 'open',
  due_on      date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index needs_project_idx on needs (project_id, created_at);

create trigger needs_updated_at before update on needs
  for each row execute function set_updated_at();

-- Something the client must approve. The decision is final once made.
create table approvals (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects (id) on delete cascade,
  milestone_id  uuid references milestones (id) on delete set null,
  title         text not null check (length(trim(title)) > 0),
  details       text,
  link_url      text,
  status        approval_status not null default 'pending',
  client_note   text,
  decided_at    timestamptz,
  decided_by    uuid references portal_users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- Decided means a decision time, and a decision time means decided.
  constraint approvals_decided_at_matches check ((status = 'pending') = (decided_at is null)),
  -- Asking for changes needs a note saying what to change.
  constraint approvals_changes_need_note check (
    status <> 'changes_requested' or length(trim(coalesce(client_note, ''))) > 0
  )
);

create index approvals_project_idx on approvals (project_id, created_at desc);
create index approvals_milestone_idx on approvals (milestone_id);

create trigger approvals_updated_at before update on approvals
  for each row execute function set_updated_at();

-- Once decided, the decision cannot change (the API also answers 409; this is the backstop).
create function approvals_decision_is_final() returns trigger
language plpgsql as $$
begin
  if old.status <> 'pending' and (
    new.status      is distinct from old.status or
    new.client_note is distinct from old.client_note or
    new.decided_at  is distinct from old.decided_at or
    new.decided_by  is distinct from old.decided_by
  ) then
    raise exception 'approval % is already decided', old.id using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger approvals_decision_final before update on approvals
  for each row execute function approvals_decision_is_final();

-- A shared file. The bytes live in the private storage bucket, this row describes them.
-- A row stays `pending` until the upload is confirmed. Path:
-- client/<clientId>/project/<projectId>/<fileId>-<safeName>
create table files (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects (id) on delete cascade,
  need_id        uuid references needs (id) on delete set null,
  approval_id    uuid references approvals (id) on delete set null,
  uploaded_by    file_uploader not null,
  storage_path   text not null unique check (length(trim(storage_path)) > 0),
  name           text not null check (length(trim(name)) > 0),
  -- 25 MB limit (26214400 bytes), same as the bucket.
  size_bytes     bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  mime           text not null default 'application/octet-stream',
  upload_status  file_upload_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- A file belongs to a need or to an approval, not both.
  constraint files_one_parent check (need_id is null or approval_id is null)
);

create index files_project_idx  on files (project_id, created_at desc);
create index files_need_idx     on files (need_id);
create index files_approval_idx on files (approval_id);
-- For the clean-up of uploads that never finished (M4).
create index files_pending_idx  on files (created_at) where upload_status = 'pending';

create trigger files_updated_at before update on files
  for each row execute function set_updated_at();

-- Access: server (service_role / secret key) only ------------------------------

alter table needs     enable row level security;
alter table approvals enable row level security;
alter table files     enable row level security;

revoke all on needs, approvals, files from anon, authenticated;

grant select, insert, update, delete on needs, approvals, files to service_role;

-- Storage: one private bucket, 25 MB per file. No policies on storage.objects, so
-- only the secret key (and the signed URLs Core creates) can reach the files.
insert into storage.buckets (id, name, public, file_size_limit)
values ('portal-files', 'portal-files', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;
