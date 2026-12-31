-- Site watchdog (Dec 31, approved by the owner): every minute, record the website's database connections and end
-- only the ones stuck for over 2 minutes: waiting on the website mid-query (active + ClientRead), or holding a
-- transaction open with nothing running. Twice (Dec 29, Dec 31) such connections piled up behind Supabase's
-- pooler and blocked every page. A query that is actually running is never ended. Records kept 7 days.
create table if not exists conn_watch (
  at timestamptz not null default now(),
  active int, idle_in_tx int, stuck_waiting int, stuck_idle_tx int, ended int, total int);
create index if not exists conn_watch_at_idx on conn_watch (at);

create or replace function site_watchdog() returns void language plpgsql as $$
declare
  a int; it int; sw int; st int; n int; ended int := 0; r record;
begin
  select count(*) filter (where state = 'active'),
         count(*) filter (where state like 'idle in transaction%'),
         count(*) filter (where state = 'active' and wait_event = 'ClientRead' and now() - state_change > interval '2 minutes'),
         count(*) filter (where state like 'idle in transaction%' and now() - state_change > interval '2 minutes'),
         count(*)
    into a, it, sw, st, n
    from pg_stat_activity
   where backend_type = 'client backend' and application_name = 'Supavisor' and pid <> pg_backend_pid();
  for r in select pid from pg_stat_activity
            where backend_type = 'client backend' and application_name = 'Supavisor' and pid <> pg_backend_pid()
              and now() - state_change > interval '2 minutes'
              and ((state = 'active' and wait_event = 'ClientRead') or state like 'idle in transaction%')
  loop
    if pg_terminate_backend(r.pid) then ended := ended + 1; end if;
  end loop;
  insert into conn_watch (active, idle_in_tx, stuck_waiting, stuck_idle_tx, ended, total) values (a, it, sw, st, ended, n);
  delete from conn_watch where at < now() - interval '7 days';
end $$;
