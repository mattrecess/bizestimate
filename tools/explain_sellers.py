"""EXPLAIN ANALYZE the industry-page likely-sellers query for one state and industry (plan only)."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
q = """explain (analyze, buffers) select id, name, city, jobs_reported, est_revenue_mid, est_ebitda_mid, est_method, sell_score, sell_signals
  from businesses b where state = 'TX' and not is_individual and coalesce(est_method, '') <> 'branch' and sell_score >= 40
  and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source in ('sec', 'public_listed'))
  and ((naics like '2382%' or (length(naics) between 4 and 5 and '2382' like naics || '%')))
  order by sell_score desc, est_revenue_mid desc nulls last, id limit 5"""
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute(q)
    for (line,) in cur.fetchall():
        print(line)
