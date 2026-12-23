"""Why some chain locations still score as likely sellers (names, websites and counts only)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg
import enrich
from load import database_url
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    chains = enrich.chain_sites(cur)
    cur.execute("""select name, website, coalesce(est_method,''), sell_score, is_individual from businesses
                   where state='OK' and sell_score >= 40 and (name ilike 'chester%%' or name ilike 'mazzio%%' or name ilike 'ted''s%%')""")
    for name, site, m, sc, ind in cur.fetchall()[:12]:
        d = enrich.site_domain(site)
        print(name, "|", d, "| method", m, "| score", sc, "| individual", ind, "| shared-site chain:", d in chains, "| own biz:", chains.get(d) if d in chains else "-")
    cur.execute("""select enrich_d, count(*) from (select lower(regexp_replace(regexp_replace(website, '^[a-z]+://(www\\.)?', ''), '/.*', '')) enrich_d
                   from businesses where name ilike 'chester%%' and coalesce(website,'')<>'') x group by 1 order by 2 desc limit 5""")
    print("chester sites:", cur.fetchall())
