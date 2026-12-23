"""What the likely-to-sell score has to work with, per launched state (counts only; the log is public)."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402

from load import database_url  # noqa: E402
from states import launched  # noqa: E402

with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '15min'")
    print("state | listed | website | owner | founded | age25+ | age40+ | 5500 signer | 5500 years>=2 | website_profile | score>=40")
    for st in launched():
        cur.execute("""
          with b as (select biz_key, website, owner_name, sell_score from businesses
                     where state = %s and not is_individual and coalesce(est_method, '') <> 'branch'),
               f as (select s.biz_key, (s.data ->> 'year')::int y from business_sources s join b using (biz_key) where s.source = 'founded'),
               p as (select s.biz_key from business_sources s join b using (biz_key) where s.source = 'form5500_people' and s.data ? 'signer'),
               w as (select s.biz_key from business_sources s join b using (biz_key) where s.source = 'website_profile'),
               h as (select h.biz_key from headcounts h join b using (biz_key) where h.source = 'form5500' group by 1 having count(*) >= 2)
          select (select count(*) from b), (select count(*) from b where coalesce(website, '') <> ''),
                 (select count(*) from b where coalesce(owner_name, '') <> ''), (select count(*) from f),
                 (select count(*) from f where y <= 2001), (select count(*) from f where y <= 1986),
                 (select count(*) from p), (select count(*) from h), (select count(*) from w),
                 (select count(*) from b where sell_score >= 40)""", (st,))
        print(st, "|", " | ".join(f"{v:,}" for v in cur.fetchone()), flush=True)
    cur.execute("""select s.data ->> 'basis', count(*) from business_sources s join businesses b using (biz_key)
                   where s.source = 'founded' and b.state = 'OK' group by 1 order by 2 desc""")
    print("OK founded basis:", cur.fetchall())
    cur.execute("""select owner_source, count(*) from businesses where state = 'OK' and sell_score >= 40 group by 1 order by 2 desc""")
    print("OK likely sellers by owner source:", cur.fetchall())
    cur.execute("""select sig, count(*) from businesses b, jsonb_array_elements_text(b.sell_signals) sig
                   where b.state = 'OK' and b.sell_score >= 40 group by 1 order by 2 desc limit 0""")
    cur.execute("""select regexp_replace(sig, '[0-9]+', 'N', 'g') k, count(*) from businesses b, jsonb_array_elements_text(b.sell_signals) sig
                   where b.state = 'OK' and b.sell_score >= 40 group by 1 order by 2 desc limit 12""")
    print("OK likely-seller signals:", cur.fetchall())
