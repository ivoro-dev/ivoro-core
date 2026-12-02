-- Fixed stages (2 Dec 2026).
--
-- Stages are no longer edited in Settings. Every new lead, whatever its source,
-- starts at one stage (New) with a follow-up date of today. The per-source
-- start_for flag is replaced by a single is_start flag.

alter table crm_options add column is_start boolean not null default false;

-- One-time data fix: the start stage is New. (Live data had drifted: no outbound
-- start, and "First message sent" marked as the website start.)
update crm_options set is_start = true
where list = 'stage' and lower(label) = 'new' and not archived;

do $$
begin
  if (select count(*) from crm_options where is_start) <> 1 then
    raise exception 'Expected exactly one active stage called New.';
  end if;
end;
$$;

-- Dropping the column also drops crm_options_start_unique and the flags check.
alter table crm_options drop column start_for;

alter table crm_options add constraint crm_options_flags_check
  check (list = 'stage' or (not is_closed and not needs_quiet_reason and not is_start));
alter table crm_options add constraint crm_options_start_open_check
  check (not (is_start and (is_closed or archived)));

create unique index crm_options_start_unique on crm_options (list) where is_start;
