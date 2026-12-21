"""One-off: compact etl_state (11 rows that had grown to ~56 MB of dead space from frequent rewrites).
Shows each key's size (sizes only), then VACUUM FULL with a short lock timeout so it never blocks a running
load: if the table is busy it retries a few times and gives up. Run via the DB probe workflow."""
import os
import time

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")


def size(cur):
    cur.execute("select pg_total_relation_size('etl_state')")
    return cur.fetchone()[0] / 1e6


with psycopg.connect(url, connect_timeout=60, autocommit=True) as conn, conn.cursor() as cur:
    print(f"etl_state before: {size(cur):,.1f} MB")
    cur.execute("select key, pg_column_size(value), updated_at::date from etl_state order by 2 desc")
    for k, n, d in cur.fetchall():
        print(f"  {k:40s} {n / 1e3:10,.1f} KB  (updated {d})")
    cur.execute("select n_live_tup, n_dead_tup, last_autovacuum from pg_stat_user_tables where relname = 'etl_state'")
    print("live / dead rows, last autovacuum:", cur.fetchone())
    cur.execute("set lock_timeout = '10s'")
    for attempt in range(1, 7):
        try:
            cur.execute("vacuum (full, analyze) etl_state")
            print(f"VACUUM FULL done (attempt {attempt})")
            break
        except psycopg.errors.LockNotAvailable:
            print(f"attempt {attempt}: table busy, waiting 60s")
            time.sleep(60)
    else:
        print("gave up: table stayed busy; nothing changed")
    print(f"etl_state after: {size(cur):,.1f} MB")
