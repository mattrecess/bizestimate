"""Times each database lookup a company page makes (read-only), for sample companies in big states, and lists the
indexes on the tables involved. Prints timings and plan lines only (no company data)."""
import os
import time

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
conn = psycopg.connect(url, autocommit=True, connect_timeout=60)
cur = conn.cursor()
cur.execute("set statement_timeout = '60s'")
for t in ["business_lenders", "business_sources", "headcounts", "transactions", "business_comps", "ppp_loans", "businesses"]:
    cur.execute("select indexdef from pg_indexes where tablename = %s", (t,))
    print(t, "indexes:", [r[0].split(" USING ")[1] for r in cur.fetchall()])
    cur.execute("select reltuples::bigint from pg_class where relname = %s", (t,))
    print("   rows ~", f"{cur.fetchone()[0]:,}")

ids = []
for st in ["TX", "NY", "CA", "OK", "FL"]:
    cur.execute("select id from businesses where state = %s and indexable and id %% 997 = 3 limit 2", (st,))
    ids += [r[0] for r in cur.fetchall()]

Q = {
    "row": """select b.id, (select p.id from businesses p where p.biz_key = to_jsonb(b) ->> 'parent_key') as parent_id
              from businesses b left join lateral (select * from industry_benchmarks where b.naics like naics_prefix || '%%'
              order by length(naics_prefix) desc limit 1) ib on true where b.id = %(id)s""",
    "meta": """select (select s.data ->> 'summary' from business_sources s join businesses bb on bb.biz_key = s.biz_key
                 where bb.id = %(id)s and s.source = 'website_offering'),
               exists (select 1 from businesses bb where bb.id = %(id)s and coalesce(to_jsonb(bb) ->> 'phone', '') <> '')""",
    "loans": "select * from ppp_loans where business_id = %(id)s",
    "headcounts": """select h.year from headcounts h join businesses b on b.biz_key = h.biz_key where b.id = %(id)s and h.source = 'form5500'""",
    "sources": """select s.source from business_sources s join businesses b on b.biz_key = s.biz_key where b.id = %(id)s""",
    "transactions": """select t.buyer from transactions t join businesses b on b.biz_key = t.biz_key where b.id = %(id)s and t.is_public""",
    "comps": """select c.id from business_comps bc cross join unnest(bc.comps) with ordinality as u(cid, n) join businesses c on c.id = u.cid
                where bc.id = %(id)s""",
    "lenders": """select bl.lender_key from business_lenders bl where bl.business_id = %(id)s group by 1""",
    "locations": """select c.id from businesses c join businesses p on c.parent_key = p.biz_key where p.id = %(id)s""",
    "prospects_src": """select s.data -> 'markets' from business_sources s join businesses x on x.biz_key = s.biz_key
                        where x.id = %(id)s and s.source = 'website_offering'""",
}
tot = {k: [] for k in Q}
for i in ids:
    for k, q in Q.items():
        t = time.time()
        try:
            cur.execute(q, {"id": i}); cur.fetchall()
        except Exception as e:  # noqa: BLE001
            print(k, "error", type(e).__name__); conn.rollback() if not conn.autocommit else None
        tot[k].append((time.time() - t) * 1000)
print(f"\n{len(ids)} companies; ms per lookup (median / max):")
for k, v in tot.items():
    v.sort(); print(f"  {k:14} {v[len(v)//2]:7.0f} {v[-1]:7.0f}")
for k in ["lenders", "headcounts", "locations", "row"]:
    cur.execute("explain (analyze, buffers) " + Q[k], {"id": ids[0]})
    print(f"\nplan {k}:"); [print("  ", r[0][:140]) for r in cur.fetchall()[:8]]
