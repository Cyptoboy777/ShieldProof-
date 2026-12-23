-- Run once per isolated deployment. Keep service credentials server-side.
-- statement
create table if not exists sp_events (
 id uuid primary key, actor text not null, skill text not null, counts jsonb not null,
 created timestamptz not null default now(), state text not null default 'pending'
 check(state in ('pending','done','unknown'))
);
-- statement
create index if not exists sp_latest on sp_events (created desc);
-- statement
create index if not exists sp_actor on sp_events (actor,created);
-- statement
create table if not exists sp_ledger(seq bigint primary key, amount bigint not null check(amount>0), skill text not null);
-- statement
create or replace function sp_reserve(p_id uuid,p_actor text,p_skill text,p_counts jsonb)
returns text language plpgsql as $$
begin
 perform pg_advisory_xact_lock(172945121);
 if exists(select 1 from sp_events where id=p_id) then
   if exists(select 1 from sp_events where id=p_id and actor=p_actor and skill=p_skill and counts=p_counts and state='done') then return 'done'; end if;
   return 'conflict';
 end if;
 if (select count(*) from sp_events where created>now()-interval '24 hours')>=500
 or (select count(*) from sp_events where actor=p_actor and created>now()-interval '24 hours')>=20 then return 'limited'; end if;
 insert into sp_events(id,actor,skill,counts) values(p_id,p_actor,p_skill,p_counts);
 return 'reserved';
end $$;
-- statement
create or replace view sp_totals as
with completed as (select * from sp_events where state='done'),
items as (select key,sum(value::int) as n from completed, lateral jsonb_each_text(counts) group by key),
usage as (select skill,count(*) as n from completed group by skill),
charges as (select skill,sum(amount) as n from sp_ledger group by skill),
latest as (select skill,date_trunc('minute',created) as at,
 (select coalesce(sum(value::int),0) from jsonb_each_text(counts)) as total
 from completed order by created desc limit 12)
select jsonb_build_object('docs',count(*),'unique',count(distinct actor),
'counts',coalesce((select jsonb_object_agg(key,n) from items),'{}'),
'bySkill',coalesce((select jsonb_object_agg(skill,n) from usage),'{}'),
'charges',coalesce((select jsonb_object_agg(skill,n/1000000.0) from charges),'{}'),
'credits',coalesce((select sum(n)/1000000.0 from charges),0),
'recent',coalesce((select jsonb_agg(latest order by at desc) from latest),'[]')) as stats from completed;

-- One-use rendezvous for a T3 wallet challenge across serverless instances.
-- statement
create table if not exists sp_login(
 key_hash text primary key, signature text, expires timestamptz not null default now()+interval '60 seconds'
);
-- statement
create table if not exists sp_sessions(
 key_hash text primary key, actor text not null, network text not null,
 expires timestamptz not null default now()+interval '15 minutes'
);
-- statement
create index if not exists sp_session_expiry on sp_sessions(expires);

-- statement
create table if not exists sp_sync (
  singleton boolean primary key check (singleton),
  next_run timestamptz not null
);
-- statement
alter table sp_sync add column if not exists result jsonb;

-- statement
create table if not exists sp_meter (digest text primary key, stage text not null, contract_id bigint, updated timestamptz not null default now());
-- statement
create table if not exists sp_measurement(
  event text primary key, skill text not null, revision bigint unique,
  amount bigint check(amount>0), state text not null,
  check((state='measured') = (amount is not null and revision is not null))
);
