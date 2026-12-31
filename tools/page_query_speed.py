"""Times each database query a company page runs (warm cache, several sample pages), and lists the indexes on the
tables they read. Timings and counts only."""
import os, time, psycopg
url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
IDS = [18906105, 15166015, 1333593, 1289747, 19363923]
Q = {
  "row": "select * from businesses b where b.id = %s",
  "headcounts": "select h.year, h.employees from headcounts h join businesses b on b.biz_key = h.biz_key where b.id = %s and h.source = 'form5500' order by h.year",
  "sources": "select s.source from business_sources s join businesses b on b.biz_key = s.biz_key where b.id = %s",
  "loans": "select loan_number from ppp_loans where business_id = %s",
  "transactions": "select t.buyer from transactions t join businesses b on b.biz_key = t.biz_key where b.id = %s",
  "property": "select p.parcel_id from business_property p join businesses b on b.biz_key = p.biz_key where b.id = %s",
  "twins": "select title_street from page_twins where id = %s",
  "lenders": "select lender_key from business_lenders where business_id = %s",
  "locations": "select c.id from businesses c join businesses p on c.parent_key = p.biz_key where p.id = %s",
}
with psycopg.connect(url) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = 60000")
    for name, q in Q.items():
        ts = []
        for i in IDS:
            t = time.time(); cur.execute(q, (i,)); cur.fetchall(); ts.append((time.time() - t) * 1000)
        print(f"{name:13} max {max(ts):8.1f} ms  median {sorted(ts)[len(ts)//2]:7.1f} ms")
    for t in ["headcounts", "business_sources", "transactions", "business_property", "businesses"]:
        cur.execute("select indexname, indexdef from pg_indexes where tablename = %s", (t,))
        print(t, "->", "; ".join(d.split(" USING ")[1] if " USING " in d else d for _, d in cur.fetchall())[:300])
    cur.execute("select count(*) from headcounts")
    print("headcounts rows:", cur.fetchone()[0])
