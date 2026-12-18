"""Read-only: preview the top 100 most valuable private Oklahoma companies by our estimates (public estimates,
names and cities only). Run via the DB probe workflow (script: top100)."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("""
        select b.name, b.city, coalesce(b.naics, ''), b.est_method, b.jobs_reported, round(b.est_revenue_mid / 1e6, 1),
               round(b.est_value_mid / 1e6, 1), b.owner_name is not null
        from businesses b
        where b.est_value_mid > 0 and not b.is_nonprofit and not b.is_individual
          and not starts_with(coalesce(b.naics, ''), '813') and not starts_with(coalesce(b.naics, ''), '5221')
          and coalesce(b.est_method, '') in ('employees', 'retirement_plan', 'fleet', 'verified')
          and not exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = 'sec')
        order by b.est_value_mid desc limit 120""")
    for i, (name, city, naics, method, jobs, rev, val, owner) in enumerate(cur.fetchall(), 1):
        print(f"{i:3d}. {name[:42]:42s} {city or '':15s} {naics:6s} {method:15s} jobs {jobs or '-':>5} rev ${rev}M val ${val}M owner {'y' if owner else '-'}")
