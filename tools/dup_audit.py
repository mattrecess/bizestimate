"""Indexable pages sharing a name and city: same street address (likely the same business twice) or different. Counts only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '30min'")
    cur.execute("""with d as (select lower(name) n, lower(coalesce(city,'')) c, state, count(*) k,
                     count(distinct lower(regexp_replace(coalesce(address,''), '[^a-z0-9]', '', 'gi'))) a,
                     count(distinct naics) i
                   from businesses where indexable group by 1,2,3 having count(*) > 1)
                   select count(*), sum(k), count(*) filter (where a = 1), sum(k) filter (where a = 1),
                          count(*) filter (where a = 1 and i = 1), sum(k) filter (where a = 1 and i = 1) from d""")
    g, n, sa, san, sai, sain = cur.fetchone()
    print(f"name+city groups {g:,} ({n:,} pages); same address {sa:,} groups ({san:,} pages), of which same industry too {sai:,} ({sain:,} pages)")
