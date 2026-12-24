"""Fill missing counties from map pins for every launched state now (counts only)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg
import counties
from load import database_url
from states import launched
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    for st in launched(cur):
        with conn.transaction():
            counties.fill(cur, st)
    cur.execute("""select state, count(*), count(*) filter (where coalesce(county,'') <> '') from businesses
                   where state = any(%s) group by 1 order by 1""", (launched(cur),))
    for st, n, c in cur.fetchall():
        print(f"{st}: {c:,} of {n:,} with a county ({100 * c / n:.0f}%)")
