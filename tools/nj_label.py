"""Sets the New Jersey rows' source label (matches etl/property_states.py)."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("update business_property set source = 'New Jersey property tax list (MOD-IV, 2026)' where state = 'NJ'")
    print("NJ rows relabelled:", cur.rowcount)
