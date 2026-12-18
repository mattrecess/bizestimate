"""Read-only: how many business pages are thin (built only from industry averages, nothing specific to the company)
versus substantive, counts only. Run via the DB probe workflow (script: thin_pages)."""
import os

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("""
        select coalesce(est_method, '?') as m, count(*),
               count(*) filter (where coalesce(owner_name, '') <> ''),
               count(*) filter (where coalesce(website, '') <> ''),
               count(*) filter (where exists (select 1 from business_sources s where s.biz_key = b.biz_key and s.source = 'website_offering'))
        from businesses b where not is_individual and coalesce(est_method, '') <> 'branch'
        group by 1 order by 2 desc""")
    print("method | pages | with owner | with website | with 'what they do' description")
    for r in cur.fetchall():
        print(" | ".join(f"{x:,}" if isinstance(x, int) else str(x) for x in r))
    cur.execute("""select count(*) from businesses b where not is_individual and coalesce(est_method, '') = 'industry_average'
                   and coalesce(owner_name, '') = '' and not exists (select 1 from business_sources s where s.biz_key = b.biz_key
                   and s.source in ('website_offering', 'website_profile', 'founded', 'fmcsa', 'sba_loans', 'contracts'))""")
    print("thin pages (industry average, no owner, no company-specific record):", f"{cur.fetchone()[0]:,}")
