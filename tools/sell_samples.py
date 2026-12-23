"""Signal texts behind new likely-sellers outside Oklahoma: counts per pattern, and business names with their
signals for a spot check (public estimates only, no contact data)."""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg
from load import database_url
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("""select state, regexp_replace(sig, '[0-9]+', 'N', 'g') p, count(*) from businesses b, jsonb_array_elements_text(b.sell_signals) sig
                   where state <> 'OK' and sell_score >= 40 group by 1, 2 order by 1, 3 desc""")
    for r in cur.fetchall():
        p = re.sub(r"Still run by the .* family", "Still run by the X family", r[1])
        print(r[0], p, r[2])
    cur.execute("""select state, name, sell_score, sell_signals from businesses where state in ('TX','MO','KS') and sell_score >= 40
                   order by random() limit 12""")
    for r in cur.fetchall(): print("sample:", r)
