"""Read-only: usage counts that drive the site's monthly costs (counts only). Run via the DB probe workflow."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("select pg_size_pretty(pg_database_size(current_database())), pg_database_size(current_database())")
    print("database size:", cur.fetchone())
    for table, col in [("owner_search_log", "created_at"), ("banker_lookups", "created_at"), ("owner_contact_reveals", "revealed_at")]:
        cur.execute("select to_regclass(%s) is not null", (table,))
        if not cur.fetchone()[0]:
            print(table, "missing"); continue
        cur.execute(f"select column_name from information_schema.columns where table_name = %s", (table,))
        cols = [r[0] for r in cur.fetchall()]
        c = col if col in cols else next((x for x in cols if x.endswith("_at")), None)
        cur.execute(f"select count(*) filter (where {c} > now() - interval '30 days'), count(*) from {table}")
        print(f"{table} last 30 days / all time:", cur.fetchone())
        if table == "owner_search_log" and "kind" in cols:
            cur.execute(f"select kind, count(*) from {table} where {c} > now() - interval '30 days' group by 1 order by 2 desc")
            print("  by kind:", cur.fetchall())
    cur.execute("select to_regclass('etl_state') is not null")
    if cur.fetchone()[0]:
        cur.execute("select key, left(value::text, 120) from etl_state where key ~* '(total|count|spent|cost|searched|submitted)' order by key")
        for r in cur.fetchall(): print("etl_state", r)
