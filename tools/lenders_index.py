"""Index business_lenders by business, for the company page's bank lookup (it scanned the whole lender index: ~200 ms
and 55,000 pages of memory per view). Built CONCURRENTLY, so the site keeps working."""
import os
import time

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, autocommit=True, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = 0")
    t = time.time()
    cur.execute("create index concurrently if not exists business_lenders_business_idx on business_lenders (business_id)")
    print(f"built in {time.time() - t:.0f} s")
    cur.execute("select id from businesses where state = 'TX' and indexable limit 1")
    (i,) = cur.fetchone()
    t = time.time()
    cur.execute("select lender_key from business_lenders where business_id = %s group by 1", (i,)); cur.fetchall()
    print(f"lookup now {1000 * (time.time() - t):.0f} ms (includes network)")
