"""Sample page ids with a building per state (one owner-occupied, one leased), for the live check. Ids only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("""select p.state, p.owner_is_business, min(b.id) from business_property p join businesses b on b.biz_key = p.biz_key
                   where b.indexable group by 1, 2 order by 1, 2""")
    print("IDS", ",".join(str(r[2]) for r in cur.fetchall()))
    cur.execute("select state, count(*), count(*) filter (where owner_is_business) from business_property group by 1 order by 1")
    print("BY STATE", cur.fetchall())
