"""Sample page ids with a Florida building, for the live check: two that own it, two that lease. Ids only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    for own in (True, False):
        cur.execute("""select b.id from business_property p join businesses b on b.biz_key = p.biz_key
                       where p.owner_is_business = %s and b.indexable and p.year_built is not null order by b.id limit 2""", (own,))
        print(("OWN" if own else "LEASE"), ",".join(str(r[0]) for r in cur.fetchall()))
