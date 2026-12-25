"""Schedule A coverage by state, and one business id with it for a page check. Counts and an id only."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "etl"))
import psycopg  # noqa: E402
from load import database_url  # noqa: E402
with psycopg.connect(database_url()) as conn, conn.cursor() as cur:
    cur.execute("""select b.state, count(*) filter (where s.source = 'benefits_insurance'),
                          count(*) filter (where s.source = 'benefits_brokers')
                   from business_sources s join businesses b on b.biz_key = s.biz_key
                   where s.source in ('benefits_insurance', 'benefits_brokers') group by 1 order by 2 desc""")
    print("state, with insurers, with brokers/premiums:", cur.fetchall())
    cur.execute("""select b.id from business_sources s join businesses b on b.biz_key = s.biz_key
                   where s.source = 'benefits_insurance' and b.state = 'OK' order by b.est_revenue_mid desc limit 1""")
    print("CHECK_ID", cur.fetchone()[0])
