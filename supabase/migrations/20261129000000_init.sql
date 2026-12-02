-- Ivoro Core schema: CRM (spec v1, 29 Nov 2026) + blog posts and reels.
--
-- Access is server-side only through the secret key. RLS is on with no
-- policies, and anon/authenticated have no privileges, so the publishable key
-- can read or write nothing.

create extension if not exists pgcrypto;

-- Helpers ---------------------------------------------------------------------

create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================================
-- CRM
-- =============================================================================

-- Fixed lists (the auto rules depend on these values) --------------------------

create type lead_source    as enum ('website', 'linkedin', 'instagram', 'referral', 'other');
create type audit_status   as enum ('not_offered', 'offered', 'sent');
create type activity_type  as enum ('message_sent', 'reply_received', 'follow_up', 'call', 'audit_sent', 'proposal_sent', 'note');
create type deal_status    as enum ('open', 'won', 'lost');

-- Editable lists ----------------------------------------------------------------
-- One table for every editable select. Options are archived, never deleted, so
-- old records keep their label. Stage options carry the flags that drive the
-- stage rules, so stages can be renamed, added or reordered without a rebuild.

create table crm_options (
  id                  uuid primary key default gen_random_uuid(),
  list                text not null check (list in ('industry', 'stage', 'quiet_reason', 'offer', 'lost_reason')),
  label               text not null check (length(trim(label)) > 0),
  position            integer not null default 0,
  archived            boolean not null default false,
  -- Stage only:
  is_closed           boolean not null default false, -- lead is finished, no follow-up date needed
  needs_quiet_reason  boolean not null default false, -- shows the quiet reason field
  start_for           text check (start_for in ('website', 'outbound')), -- default stage for new leads
  created_at          timestamptz not null default now(),
  check (list = 'stage' or (not is_closed and not needs_quiet_reason and start_for is null))
);

create unique index crm_options_label_unique on crm_options (list, lower(label)) where not archived;
create unique index crm_options_start_unique on crm_options (list, start_for) where start_for is not null;
create index crm_options_list_idx on crm_options (list, position);

create or replace function crm_option_in_list(option_id uuid, list_name text)
returns boolean language sql stable as $$
  select option_id is null or exists (select 1 from crm_options where id = option_id and list = list_name);
$$;

-- Leads -------------------------------------------------------------------------

create table leads (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null check (length(trim(name)) > 0),
  business_name         text,
  email                 text,
  website               text,
  linkedin              text,
  instagram             text,
  country               text check (country ~ '^[A-Z]{2}$'), -- ISO 3166-1 alpha-2
  industry_id           uuid references crm_options (id),
  source                lead_source not null,
  source_detail         text, -- filled by the website: form/page + UTM. Hidden in the UI.
  stage_id              uuid not null references crm_options (id),
  quiet_reason_id       uuid references crm_options (id),
  next_follow_up        date,
  audit_status          audit_status,
  audit_link            text,
  profile_summary       text,
  conversation_summary  text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index leads_stage_idx on leads (stage_id);
create index leads_follow_up_idx on leads (next_follow_up);
create index leads_created_at_idx on leads (created_at desc);

create trigger leads_updated_at before update on leads
  for each row execute function set_updated_at();

-- Stage rules: open leads need a follow-up date, closed leads drop it, and the
-- quiet reason only exists while the stage asks for one.
create or replace function crm_apply_stage_rules()
returns trigger language plpgsql as $$
declare
  st crm_options;
begin
  if not crm_option_in_list(new.industry_id, 'industry') then
    raise exception 'industry_id must be an industry option.' using errcode = '23514';
  end if;
  if not crm_option_in_list(new.quiet_reason_id, 'quiet_reason') then
    raise exception 'quiet_reason_id must be a quiet reason option.' using errcode = '23514';
  end if;

  select * into st from crm_options where id = new.stage_id and list = 'stage';
  if not found then
    raise exception 'stage_id must be a stage option.' using errcode = '23514';
  end if;

  if st.is_closed then
    new.next_follow_up := null;
  elsif new.next_follow_up is null then
    raise exception 'Open leads need a next follow-up date.' using errcode = '23514';
  end if;

  if not st.needs_quiet_reason then
    new.quiet_reason_id := null;
  end if;

  return new;
end;
$$;

create trigger leads_stage_rules before insert or update on leads
  for each row execute function crm_apply_stage_rules();

-- Activities --------------------------------------------------------------------

create table activities (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid not null references leads (id) on delete cascade,
  occurred_at  timestamptz not null default now(),
  type         activity_type not null,
  note         text,
  created_at   timestamptz not null default now()
);

create index activities_lead_idx on activities (lead_id, occurred_at desc);

-- Deals ---------------------------------------------------------------------------

create table deals (
  id                     uuid primary key default gen_random_uuid(),
  lead_id                uuid not null references leads (id) on delete cascade,
  offer_id               uuid references crm_options (id),
  value                  numeric(12, 2) check (value >= 0),
  currency               char(3) not null default 'USD',
  proposal_link          text,
  proposal_sent_on       date,
  status                 deal_status not null default 'open',
  lost_reason_id         uuid references crm_options (id),
  care_retainer          boolean not null default false,
  care_retainer_monthly  numeric(12, 2) check (care_retainer_monthly >= 0),
  close_date             date,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  check (status = 'lost' or lost_reason_id is null),
  check (care_retainer or care_retainer_monthly is null)
);

create index deals_lead_idx on deals (lead_id);

create trigger deals_updated_at before update on deals
  for each row execute function set_updated_at();

create or replace function crm_check_deal_options()
returns trigger language plpgsql as $$
begin
  if not crm_option_in_list(new.offer_id, 'offer') then
    raise exception 'offer_id must be an offer option.' using errcode = '23514';
  end if;
  if not crm_option_in_list(new.lost_reason_id, 'lost_reason') then
    raise exception 'lost_reason_id must be a lost reason option.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger deals_check_options before insert or update on deals
  for each row execute function crm_check_deal_options();

-- Website form submissions (raw payload + consent, kept for the record) -----------

create table form_submissions (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid references leads (id) on delete set null,
  consent     boolean not null,
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);

create index form_submissions_lead_idx on form_submissions (lead_id);

-- Lead overview: leads + auto fields from activities + stage flags ----------------

create view lead_overview with (security_invoker = true) as
select
  l.*,
  st.is_closed,
  st.needs_quiet_reason,
  coalesce(a.follow_ups_done, 0) as follow_ups_done,
  a.first_touch,
  a.last_touch
from leads l
join crm_options st on st.id = l.stage_id
left join lateral (
  select
    count(*) filter (where type = 'follow_up')::int as follow_ups_done,
    min(occurred_at) as first_touch,
    max(occurred_at) as last_touch
  from activities
  where lead_id = l.id
) a on true;

-- Starting lists --------------------------------------------------------------------

insert into crm_options (list, label, position, is_closed, needs_quiet_reason, start_for) values
  ('stage', 'New',                 10, false, false, 'website'),
  ('stage', 'First message sent',  20, false, false, 'outbound'),
  ('stage', 'Conversing',          30, false, false, null),
  ('stage', 'Audit sent',          40, false, false, null),
  ('stage', 'Call booked',         50, false, false, null),
  ('stage', 'Proposal sent',       60, false, false, null),
  ('stage', 'Won',                 70, true,  false, null),
  ('stage', 'Lost',                80, true,  false, null),
  ('stage', 'Gone quiet',          90, false, true,  null),
  ('stage', 'Not interested',     100, true,  false, null),
  ('stage', 'Parked',             110, false, false, null);

insert into crm_options (list, label, position) values
  ('industry', 'Marketing studio', 10),
  ('industry', 'Creative studio',  20),
  ('industry', 'Trainer',          30),
  ('industry', 'Executive',        40),
  ('industry', 'Coach',            50),
  ('industry', 'Consultant',       60),
  ('industry', 'Strategist',       70),
  ('industry', 'Other',            80),
  ('quiet_reason', 'Left on seen',              10),
  ('quiet_reason', 'Never opened',              20),
  ('quiet_reason', 'Dropped mid-conversation',  30),
  ('offer', 'Business HQ', 10),
  ('lost_reason', 'Price',       10),
  ('lost_reason', 'Timing',      20),
  ('lost_reason', 'No reply',    30),
  ('lost_reason', 'Chose other', 40),
  ('lost_reason', 'Not a fit',   50);

-- =============================================================================
-- Content
-- =============================================================================

create type content_status as enum ('draft', 'published');

create table blog_posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  excerpt       text,
  body          text not null default '',
  status        content_status not null default 'draft',
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index blog_posts_published_idx on blog_posts (status, published_at desc);

create trigger blog_posts_updated_at before update on blog_posts
  for each row execute function set_updated_at();

create table reels (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  title         text not null,
  video_url     text not null,
  transcript    text,
  status        content_status not null default 'draft',
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index reels_published_idx on reels (status, published_at desc);

create trigger reels_updated_at before update on reels
  for each row execute function set_updated_at();

-- =============================================================================
-- Access: server (service_role / secret key) only
-- =============================================================================

alter table crm_options      enable row level security;
alter table leads            enable row level security;
alter table activities       enable row level security;
alter table deals            enable row level security;
alter table form_submissions enable row level security;
alter table blog_posts       enable row level security;
alter table reels            enable row level security;

revoke all on crm_options, leads, activities, deals, form_submissions, blog_posts, reels, lead_overview
  from anon, authenticated;

grant select, insert, update, delete on crm_options, leads, activities, deals, form_submissions, blog_posts, reels
  to service_role;
grant select on lead_overview to service_role;
