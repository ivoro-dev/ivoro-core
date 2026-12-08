-- The demo client for sales calls: made-up data, never a real client. At most one.
alter table clients add column is_demo boolean not null default false;
create unique index clients_one_demo on clients (is_demo) where is_demo;
