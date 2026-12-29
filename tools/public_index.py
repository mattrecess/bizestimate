"""Build the public-companies partial index concurrently, then time the likely-sellers query as the site runs it."""
import os
import time

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, autocommit=True, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = 0")
    t = time.time()
    cur.execute("create index concurrently if not exists business_sources_public_idx on business_sources (biz_key) "
                "where source in ('sec', 'public_listed')")
    print(f"index: {time.time() - t:.0f} s", flush=True)
    cur.execute("analyze business_sources")
    for st in ("TX", "CA", "OK"):
        t = time.time()
        cur.execute("""select id from businesses where state = %s and not is_individual and coalesce(est_method, '') <> 'branch'
          and sell_score >= 40 and biz_key not in (select biz_key from business_sources where source in ('sec', 'public_listed'))
          and (naics like '2382%%' or (length(naics) between 4 and 5 and '2382' like naics || '%%'))
          order by sell_score desc, est_revenue_mid desc nulls last, id limit 5""", (st,))
        cur.fetchall()
        print(f"sellers query {st}: {1000 * (time.time() - t):.0f} ms", flush=True)
