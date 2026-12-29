"""End the website's database connections stuck for over 2 minutes (approved by the owner, Dec 29). Counts only."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, autocommit=True, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("""select pid, state from pg_stat_activity
                   where backend_type = 'client backend' and application_name = 'Supavisor' and pid <> pg_backend_pid()
                     and state in ('active', 'idle in transaction', 'idle in transaction (aborted)')
                     and now() - state_change > interval '2 minutes'""")
    rows = cur.fetchall()
    ended = 0
    for pid, _ in rows:
        cur.execute("select pg_terminate_backend(%s)", (pid,))
        ended += cur.fetchone()[0]
    print(f"stuck: {len(rows)}, ended: {ended}")
    cur.execute("select pg_sleep(5)")
    cur.execute("""select state, count(*) from pg_stat_activity where backend_type = 'client backend' and application_name = 'Supavisor'
                   group by 1""")
    print("website connections now:", cur.fetchall())
