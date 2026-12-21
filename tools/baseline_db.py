"""Read-only: database size baseline for the multi-state rollout (sizes and counts only; the log is public).
Run via the DB probe workflow (script: baseline_db)."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select pg_database_size(current_database())")
    total = cur.fetchone()[0]
    print(f"database: {total / 1e6:,.0f} MB")
    cur.execute("""select c.relname, pg_total_relation_size(c.oid), c.reltuples::bigint
                   from pg_class c join pg_namespace n on n.oid = c.relnamespace
                   where n.nspname = 'public' and c.relkind = 'r' order by 2 desc limit 30""")
    for name, size, rows in cur.fetchall():
        print(f"  {name:32s} {size / 1e6:9,.1f} MB  ~{max(rows, 0):>10,} rows")
    cur.execute("select state, count(*) from businesses group by 1 order by 2 desc limit 10")
    print("businesses by state:", cur.fetchall())
    cur.execute("select count(*) from businesses")
    n = cur.fetchone()[0]
    print(f"bytes per business, whole database: {total / max(n, 1):,.0f}")
    # Per-business tables that a new state adds rows to.
    per_biz = 0
    for t in ("businesses", "ppp_loans", "map_points", "business_comps", "business_sources", "headcounts"):
        cur.execute("select to_regclass(%s) is not null", (t,))
        if cur.fetchone()[0]:
            cur.execute("select pg_total_relation_size(%s)", (t,))
            per_biz += cur.fetchone()[0]
    print(f"bytes per business, core tables only: {per_biz / max(n, 1):,.0f}")
    cur.execute("select count(*) from businesses where est_method = 'industry_average'")
    print("map-only (industry average) listings:", cur.fetchone()[0])
