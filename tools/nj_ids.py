"""Three NJ sample page ids with a building and a year built, for the live check. Ids only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("""select b.id from business_property p join businesses b on b.biz_key = p.biz_key
                   where p.state = 'NJ' and b.indexable and p.year_built is not null order by b.id desc limit 3""")
    print("NJIDS", ",".join(str(r[0]) for r in cur.fetchall()))
