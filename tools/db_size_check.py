"""Server memory settings and database size (to confirm a compute upgrade). Settings and sizes only."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    for k in ("shared_buffers", "effective_cache_size", "work_mem", "max_connections"):
        cur.execute(f"show {k}"); print(k, cur.fetchone()[0])
    cur.execute("select pg_size_pretty(pg_database_size(current_database()))"); print("db size", cur.fetchone()[0])
    cur.execute("""select relname, pg_size_pretty(pg_total_relation_size(oid)) from pg_class
                   where relkind = 'r' and relnamespace = 'public'::regnamespace order by pg_total_relation_size(oid) desc limit 8""")
    for r in cur.fetchall(): print(" ", *r)
