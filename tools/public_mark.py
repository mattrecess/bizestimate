"""Run enrich.apply_public_listed for every launched state now (load.py runs it on each load), then rebuild the map
tables. Counts only."""
import json
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
import enrich  # noqa: E402
from load import database_url  # noqa: E402
LAUNCHED = json.load(open(os.path.join(os.path.dirname(__file__), "..", "web", "lib", "launched-states.json")))
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '30min'")
    for st in LAUNCHED:
        with conn.transaction():
            enrich.apply_public_listed(cur, st)
    cur.execute("select count(*) from business_sources where source = 'public_listed'")
    print("public_listed total:", cur.fetchone()[0])
