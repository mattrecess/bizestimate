"""Drop indexes that db/schema.sql no longer creates (duplicate or unused), without blocking the site:
DROP INDEX CONCURRENTLY, one at a time, then print the database size."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

DROP = ["businesses_name_trgm_idx", "businesses_sector_idx", "businesses_latlon_idx", "businesses_rev_idx"]
with psycopg.connect(database_url(), autocommit=True) as conn, conn.cursor() as cur:
    cur.execute("select pg_size_pretty(pg_database_size(current_database()))")
    print("before:", cur.fetchone()[0])
    cur.execute("set lock_timeout = '30s'")
    for name in DROP:
        try:
            cur.execute(f"drop index concurrently if exists {name}")
            print("dropped", name, flush=True)
        except Exception as e:  # noqa: BLE001
            print("could not drop", name, type(e).__name__, str(e)[:120], flush=True)
    cur.execute("select pg_size_pretty(pg_database_size(current_database())), pg_size_pretty(pg_indexes_size('businesses'))")
    print("after: database {}, businesses indexes {}".format(*cur.fetchone()))
