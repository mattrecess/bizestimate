"""EXPLAIN ANALYZE the state landing-page queries (slow on first build). Plans, timings and settings only."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

LISTED = "state = %s and not is_individual and coalesce(est_method, '') <> 'branch'"
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '10min'")
    for k in ("shared_buffers", "effective_cache_size", "work_mem"):
        cur.execute(f"show {k}"); print(k, cur.fetchone()[0])
    cur.execute("select pg_size_pretty(pg_database_size(current_database()))"); print("db size", cur.fetchone()[0])
    for sql, p in [
        (f"select coalesce(naics, '') as naics, count(*) from businesses where {LISTED} group by 1", ("TX",)),
        (f"select count(*), percentile_cont(0.5) within group (order by est_revenue_mid) from businesses where {LISTED} and naics like '7225%%'", ("CO",)),
        (f"select id from businesses where {LISTED} and naics like '7225%%' order by est_revenue_mid desc nulls last, id limit 50", ("CO",)),
        (f"select initcap(lower(city)), count(*) from businesses where {LISTED} and naics like '7225%%' and coalesce(city,'') <> '' group by 1", ("CO",)),
    ]:
        cur.execute("explain (analyze, buffers) " + sql, p)
        print("\n".join(r[0] for r in cur.fetchall()))
        print("-----")
