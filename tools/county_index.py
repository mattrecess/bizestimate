"""Build the location filter's county index without blocking the site (create index concurrently)."""
import os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg
from load import database_url
with psycopg.connect(database_url(), autocommit=True) as conn:
    t = time.time()
    conn.execute("set statement_timeout = 0")
    conn.execute("create index concurrently if not exists businesses_county_idx on businesses (state, county)")
    print(f"businesses_county_idx ready in {time.time() - t:.0f}s")
    print(conn.execute("select pg_size_pretty(pg_relation_size('businesses_county_idx'))").fetchone())
