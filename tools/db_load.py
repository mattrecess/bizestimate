"""What the database is busy with right now: active queries grouped, with counts, oldest age and wait events."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    for _ in range(3):
        cur.execute("""select left(regexp_replace(query, '\\s+', ' ', 'g'), 110) q, count(*), max(now() - query_start)::text,
                              string_agg(distinct coalesce(wait_event_type || ':' || wait_event, 'cpu'), ',')
                       from pg_stat_activity where state = 'active' and pid <> pg_backend_pid() group by 1 order by 2 desc""")
        rows = cur.fetchall()
        print(f"--- {sum(r[1] for r in rows)} active")
        for q, n, age, w in rows[:12]:
            print(f"{n:3} x  oldest {age[:12]}  [{w[:60]}]  {q}")
        cur.execute("select pg_sleep(5)")
    cur.execute("select relname, n_dead_tup, last_autovacuum::text from pg_stat_user_tables where relname in ('businesses','business_sources')")
    for r in cur.fetchall():
        print("table", r)
    cur.execute("""select usename, application_name, state, count(*), max(now() - state_change)::text from pg_stat_activity
                   where backend_type = 'client backend' group by 1, 2, 3 order by 4 desc""")
    for r in cur.fetchall():
        print("conn", r)
    cur.execute("show max_connections")
    print("max_connections:", cur.fetchone()[0])
