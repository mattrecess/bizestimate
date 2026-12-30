"""Totals for the guides (read-only, one pass): private businesses and likely sellers (sell score 40+) by 6-digit NAICS
and state, founding decades from sale signals, and revenue bands. Aggregates only; no company names."""
import collections
import json
import os
import re

import psycopg

url = os.environ["DATABASE_URL"].strip().strip('"').replace("[", "").replace("]", "")
IND = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "industries.json")))
with psycopg.connect(url, autocommit=True, connect_timeout=60) as conn, conn.cursor() as cur:
    cur.execute("set statement_timeout = '15min'")
    cur.execute("""
      select coalesce(b.naics, '') as naics, b.state,
             count(*) as n,
             count(*) filter (where b.sell_score >= 40) as sellers,
             count(*) filter (where b.sell_score >= 40 and b.sell_signals::text ilike '%%founder still%%') as founder_run,
             count(*) filter (where b.sell_score >= 40 and b.est_revenue_mid between 1000000 and 4999999) as r1_5,
             count(*) filter (where b.sell_score >= 40 and b.est_revenue_mid between 5000000 and 24999999) as r5_25,
             count(*) filter (where b.sell_score >= 40 and b.est_revenue_mid >= 25000000) as r25,
             (substring(b.sell_signals::text from 'since (\\d{4})'))::int / 10 * 10 as decade
      from businesses b
      left join business_sources p on p.biz_key = b.biz_key and p.source in ('sec', 'public_listed')
      where not b.is_individual and coalesce(b.est_method, '') <> 'branch' and p.biz_key is null
      group by 1, 2, 9""")
    rows = cur.fetchall()

tot = collections.Counter(); by_state = collections.defaultdict(collections.Counter)
by_ind = collections.defaultdict(collections.Counter); decades = collections.Counter(); ind_dec = collections.defaultdict(collections.Counter)
for naics, st, n, s, f, a, b, c, dec in rows:
    for k, v in [("n", n), ("sellers", s), ("founder", f), ("r1_5", a), ("r5_25", b), ("r25", c)]:
        tot[k] += v; by_state[st][k] += v
    if dec: decades[dec] += s
    lab = next((i["label"] for i in IND if any(naics.startswith(p) for p in i["naics"])), None)
    if lab:
        for k, v in [("n", n), ("sellers", s), ("founder", f)]:
            by_ind[lab][k] += v
        if dec: ind_dec[lab][dec] += s
print("TOTAL", dict(tot))
print("FOUNDING DECADE of likely sellers (where known):", sorted(decades.items()))
print("\nINDUSTRY | businesses | likely sellers | share | founder-run sellers | median founding decade")
for lab, c in sorted(by_ind.items(), key=lambda kv: -kv[1]["sellers"]):
    if c["n"] < 2000: continue
    d = ind_dec[lab]; cum = 0; med = None; half = sum(d.values()) / 2
    for k in sorted(d):
        cum += d[k]
        if cum >= half: med = k; break
    print(f"{lab} | {c['n']} | {c['sellers']} | {100 * c['sellers'] / c['n']:.1f}% | {c['founder']} | {med}")
print("\nSTATE | businesses | likely sellers | share")
for st, c in sorted(by_state.items(), key=lambda kv: -kv[1]["sellers"]):
    if c["n"]: print(f"{st} | {c['n']} | {c['sellers']} | {100 * c['sellers'] / c['n']:.1f}%")
