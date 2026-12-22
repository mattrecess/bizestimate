"""Businesses per state and which loads are running (a quick, light check during a pilot). Counts only."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select state, count(*), max(updated_at) from businesses group by 1 order by 2 desc")
    for st, n, at in cur.fetchall():
        print(f"{st}: {n:,}  last change {at}")
    cur.execute("""select now() - query_start, left(regexp_replace(query, '\\s+', ' ', 'g'), 160) from pg_stat_activity
                   where state = 'active' and pid <> pg_backend_pid() and query not ilike '%pg_stat_activity%' order by 1 desc""")
    for age, q in cur.fetchall():
        print(f"running {age}: {q}")
