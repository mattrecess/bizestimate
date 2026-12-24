"""Website finder progress: searches cached and websites confirmed (counts only)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
import enrich  # noqa: E402
from load import database_url  # noqa: E402
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    c = enrich.state_get(cur, "website_find_cache", {})
    found = [v for v in c.values() if v]
    ev = {}
    for v in found:
        ev[v["evidence"]] = ev.get(v["evidence"], 0) + 1
    print(f"searched {len(c):,}; confirmed {len(found):,}; by {ev}")
