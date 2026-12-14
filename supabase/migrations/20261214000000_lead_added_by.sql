-- Who added a lead. Existing and website leads count as Danish.
alter table leads
  add column added_by text not null default 'danish' check (added_by in ('danish', 'uswa'));

-- The view's l.* was expanded when it was created, so it has to be recreated to show the new column.
drop view lead_overview;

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

revoke all on lead_overview from anon, authenticated;
grant select on lead_overview to service_role;
