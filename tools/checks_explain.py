"""EXPLAIN ANALYZE the data-load check queries that timed out on Texas. Plans and timings only."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from checks import MAX_ESTIMATE  # noqa: E402
from load import database_url  # noqa: E402

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '10min'")
    cur.execute("show statement_timeout")
    for sql, p in [
        ("""select name from businesses where state = %s and est_revenue_mid > %s order by est_revenue_mid desc nulls last limit 15""", ("TX", MAX_ESTIMATE)),
        ("""select city from businesses where state = %s and est_revenue_mid is not null and coalesce(est_method, '') <> 'branch'
            order by est_revenue_mid desc nulls last limit 1000""", ("TX",)),
    ]:
        cur.execute("explain (analyze, buffers) " + sql, p)
        print("\n".join(r[0] for r in cur.fetchall()))
        print("-----")
    cur.execute("select n_live_tup, n_dead_tup, last_autoanalyze, last_analyze from pg_stat_user_tables where relname = 'businesses'")
    print("businesses stats:", cur.fetchone())
