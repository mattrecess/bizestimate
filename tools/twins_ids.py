"""Page ids for checking twins live: one same-name group with titles to tell apart, and three duplicates. Ids only."""
import os, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("""select array_agg(t.id order by t.id) from page_twins t join businesses b on b.id = t.id
                   where t.title_street group by lower(b.name), lower(b.city), b.state having count(*) between 2 and 3 limit 2""")
    print("STREET", ",".join(str(i) for r in cur.fetchall() for i in r[0]))
    cur.execute("select id, twin_of from page_twins where twin_of is not null limit 3")
    print("TWINS", ",".join(f"{a}>{b}" for a, b in cur.fetchall()))
